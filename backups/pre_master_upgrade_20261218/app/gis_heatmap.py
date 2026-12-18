"""GIS spatial heatmap interpolation (IDW), spectral vegetation indices, and Google Earth KML export."""
from __future__ import annotations

import math
from typing import Any
import numpy as np

from .config_loader import load_crop_config, load_farms


def compute_spectral_indices(
    red: np.ndarray,
    green: np.ndarray,
    blue: np.ndarray,
    nir: np.ndarray,
    rededge: np.ndarray,
    swir: np.ndarray,
    valid: np.ndarray | None = None,
) -> dict[str, np.ndarray]:
    """Compute Sentinel-2 / UAV spectral vegetation and water indices (aligned arrays)."""
    bands = [np.asarray(a, dtype=float) for a in (red, green, blue, nir, rededge, swir)]
    shape = bands[0].shape
    v = np.ones(shape, dtype=bool) if valid is None else np.asarray(valid, dtype=bool)
    v = v & np.logical_and.reduce([np.isfinite(a) & (a >= 0.0) & (a <= 1.0) for a in bands])
    r, g, b, n, re, s = bands

    def div(num: np.ndarray, den: np.ndarray) -> np.ndarray:
        return np.divide(num, den, out=np.full(shape, np.nan), where=v & (np.abs(den) > 1e-8))

    return {
        "ndvi": div(n - r, n + r),
        "ndre": div(n - re, n + re),
        "ndmi": div(n - s, n + s),
        "evi": div(2.5 * (n - r), n + 6.0 * r - 7.5 * b + 1.0),
        "savi": div(1.5 * (n - r), n + r + 0.5),
        "vari": div(g - r, g + r - b),
    }


def _idw_grid(
    points: list[tuple[float, float, float]],
    width_m: float,
    height_m: float,
    rows: int = 12,
    cols: int = 18,
    power: float = 2.0,
) -> list[list[float]]:
    xs = np.linspace(0.5, width_m - 0.5, cols)
    ys = np.linspace(0.5, height_m - 0.5, rows)
    grid = np.zeros((rows, cols), dtype=float)
    for r_idx, gy in enumerate(ys):
        for c_idx, gx in enumerate(xs):
            w_sum = 0.0
            v_sum = 0.0
            exact = None
            for px, py, val in points:
                d = math.hypot(gx - px, gy - py)
                if d < 1e-4:
                    exact = val
                    break
                w = 1.0 / (d ** power)
                w_sum += w
                v_sum += w * val
            grid[r_idx, c_idx] = exact if exact is not None else (v_sum / max(1e-9, w_sum))
    return [[round(float(val), 3) for val in row] for row in grid]


def build_field_heatmaps(field_id: str, state: dict[str, Any] | None = None) -> dict[str, Any]:
    """Generate multi-layer 2D/3D spatial heatmaps for temperature, moisture, nutrients, stress, disease & yield."""
    farms = load_farms()
    if field_id not in farms:
        raise ValueError(f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    cfg = load_crop_config(farm["crop"], farm["system"])

    area = farm["area_m2"]
    width_m = round(math.sqrt(area * 1.5), 1)
    height_m = round(area / width_m, 1)

    nodes = (state or {}).get("spatial_nodes") or []
    base_t = (state or {}).get("air_temp_c", float(np.mean(cfg["climate"]["day_temp_opt_c"])))
    base_rh = (state or {}).get("rh_pct", float(np.mean(cfg["climate"]["rh_opt_pct"])))
    base_vwc = (state or {}).get("soil_vwc") or (farm["fc"] * 0.85)
    base_ec = (state or {}).get("root_ec_ds_m") or float(np.mean(cfg["soil_requirements"]["ec_opt_ds_m"]))

    if not nodes:
        # Synthesize 6 spatially distributed sensor readings around the plot/polyhouse
        offsets = [
            ("N1", 0.15, 0.20, -0.8, 3.0, 0.02, -0.10),
            ("N2", 0.50, 0.20, 0.1, 0.5, 0.00, 0.05),
            ("N3", 0.85, 0.20, 1.4, -3.5, -0.03, 0.18),
            ("N4", 0.15, 0.80, -0.5, 2.2, 0.015, -0.05),
            ("N5", 0.50, 0.80, 0.3, -0.5, -0.005, 0.08),
            ("N6", 0.85, 0.80, 1.8, -4.5, -0.035, 0.22),
        ]
        nodes = [
            {
                "node_id": nid,
                "x_m": round(fx * width_m, 2),
                "y_m": round(fy * height_m, 2),
                "air_temp_c": round(base_t + dt, 2),
                "rh_pct": round(max(20.0, min(99.0, base_rh + drh)), 1),
                "soil_vwc": round(max(0.05, min(0.75, base_vwc + dvwc)), 3),
                "root_ec_ds_m": round(max(0.3, base_ec + dec), 2),
            }
            for nid, fx, fy, dt, drh, dvwc, dec in offsets
        ]

    rows, cols = 12, 18
    temp_grid = _idw_grid([(n["x_m"], n["y_m"], n["air_temp_c"]) for n in nodes], width_m, height_m, rows, cols)
    rh_grid = _idw_grid([(n["x_m"], n["y_m"], n["rh_pct"]) for n in nodes], width_m, height_m, rows, cols)
    vwc_grid = _idw_grid([(n["x_m"], n["y_m"], n.get("soil_vwc") or base_vwc) for n in nodes], width_m, height_m, rows, cols)
    ec_grid = _idw_grid([(n["x_m"], n["y_m"], n.get("root_ec_ds_m") or base_ec) for n in nodes], width_m, height_m, rows, cols)

    t_arr = np.array(temp_grid)
    rh_arr = np.array(rh_grid)
    vwc_arr = np.array(vwc_grid)
    ec_arr = np.array(ec_grid)

    # Derived spatial layers: disease risk, crop stress, NDVI-proxy, and relative yield distribution
    t_opt = float(np.mean(cfg["climate"]["day_temp_opt_c"]))
    thermal_stress = np.clip(np.abs(t_arr - t_opt) / 8.0, 0.0, 1.0)
    moisture_stress = np.clip((farm["fc"] - vwc_arr) / max(0.05, farm["fc"] - farm["pwp"]), 0.0, 1.0)
    crop_stress = np.round(np.clip(0.5 * thermal_stress + 0.5 * moisture_stress, 0.0, 1.0), 3)
    disease_risk = np.round(np.clip((rh_arr - 65.0) / 35.0 * (1.0 - 0.3 * np.abs(t_arr - 22.0) / 15.0), 0.05, 0.98), 3)

    # Synthetic aligned spectral bands for open-field / under-roof multispectral visualization
    vigor = np.clip(0.85 - 0.45 * crop_stress - 0.15 * np.maximum(0.0, ec_arr - 2.4), 0.2, 0.95)
    red_b = np.clip(0.22 - 0.16 * vigor, 0.02, 0.4)
    nir_b = np.clip(0.25 + 0.48 * vigor, 0.15, 0.85)
    re_b = np.clip(0.20 + 0.22 * vigor, 0.1, 0.6)
    swir_b = np.clip(0.32 - 0.20 * (vwc_arr / max(0.1, farm["fc"])), 0.05, 0.5)
    green_b = np.clip(0.18 - 0.08 * crop_stress, 0.04, 0.3)
    blue_b = np.clip(0.08 + 0.04 * crop_stress, 0.02, 0.2)
    spectral = compute_spectral_indices(red_b, green_b, blue_b, nir_b, re_b, swir_b)

    yield_rel = np.round(np.clip(100.0 * (1.0 - 0.45 * crop_stress - 0.30 * disease_risk), 35.0, 100.0), 1)

    return {
        "field_id": field_id,
        "crop": farm["crop"],
        "system": farm["system"],
        "location_name": farm["location_name"],
        "center": {"lat": farm["lat"], "lon": farm["lon"]},
        "polygon": farm["polygon"],
        "dimensions_m": {"width": width_m, "height": height_m},
        "grid_shape": {"rows": rows, "cols": cols},
        "sensor_nodes": nodes,
        "layers": {
            "temperature_c": temp_grid,
            "humidity_pct": rh_grid,
            "soil_vwc": vwc_grid,
            "nutrient_ec_ds_m": ec_grid,
            "crop_stress": crop_stress.tolist(),
            "disease_risk": disease_risk.tolist(),
            "yield_suitability_pct": yield_rel.tolist(),
            "ndvi": np.round(spectral["ndvi"], 3).tolist(),
            "ndmi": np.round(spectral["ndmi"], 3).tolist(),
            "ndre": np.round(spectral["ndre"], 3).tolist(),
        },
        "geojson": {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "properties": {"field_id": field_id, "name": farm["name"], "crop": farm["crop"], "system": farm["system"]},
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [[[lon, lat] for lat, lon in farm["polygon"]] + [[farm["polygon"][0][1], farm["polygon"][0][0]]]],
                    },
                }
            ],
        },
    }


def export_google_earth_kml(field_id: str) -> str:
    """Export plot boundary and sensor pins as Google Earth KML."""
    farms = load_farms()
    if field_id not in farms:
        raise ValueError(f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    coords = " ".join(f"{lon},{lat},0" for lat, lon in farm["polygon"] + [farm["polygon"][0]])
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>{farm['name']}</name>
    <description>Crop: {farm['crop']} | System: {farm['system']} | Cultivar: {farm['cultivar']}</description>
    <Placemark>
      <name>{field_id} Boundary</name>
      <Style>
        <LineStyle><color>ff34a853</color><width>3</width></LineStyle>
        <PolyStyle><color>4434a853</color></PolyStyle>
      </Style>
      <Polygon>
        <outerBoundaryIs><LinearRing><coordinates>{coords}</coordinates></LinearRing></outerBoundaryIs>
      </Polygon>
    </Placemark>
    <Placemark>
      <name>Spore Cam &amp; IoT Gateway ({farm['devices'][0]})</name>
      <Point><coordinates>{farm['lon']},{farm['lat']},0</coordinates></Point>
    </Placemark>
  </Document>
</kml>"""
