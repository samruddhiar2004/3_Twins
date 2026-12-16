"""Fetch Sentinel-2 L2A (COPERNICUS/S2_SR_HARMONIZED) imagery via Google Earth Engine for Baramati, Maharashtra.

Computes NDVI, EVI, NDMI, NDRE, SAVI, and VARI using capsicum_twin/app/indices.py,
and exports grid.json + 690x515 RGB PNG overlays in capsicum_twin/assets/maps/ format.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import ee
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "capsicum_twin"))
from app.indices import indices as compute_spectral_indices  # noqa: E402

BARAMATI_LAT = 18.15
BARAMATI_LON = 74.58
GRID_ROWS = 8
GRID_COLS = 12
CELL_M = 20  # 20 m matches Sentinel-2 B5/B11 native resolution (240 m x 160 m sample block)
PNG_WIDTH = 690
PNG_HEIGHT = 515

INDEX_SPECS = {
    "ndvi": ("NDVI (Normalized Difference Vegetation Index)", "RdYlGn", -0.2, 0.9),
    "evi": ("EVI (Enhanced Vegetation Index)", "RdYlGn", -0.2, 0.9),
    "ndmi": ("NDMI (Normalized Difference Moisture Index)", "BrBG", -0.5, 0.6),
    "ndre": ("NDRE (Normalized Difference Red-Edge)", "YlGn", -0.1, 0.7),
    "savi": ("SAVI (Soil-Adjusted Vegetation Index)", "RdYlGn", -0.2, 0.8),
    "vari": ("VARI (Visible Atmospherically Resistant Index)", "RdYlGn", -0.4, 0.6),
    "water_vwc": ("Root-Zone Moisture Proxy (from NDMI)", "Blues", 0.1, 0.4),
    "water_stress": ("Water Stress Proxy (1 - scaled NDMI)", "YlOrRd", 0.0, 1.0),
    "vigor_stress_proxy": ("Vigor Stress Proxy (1 - scaled NDVI)", "YlOrRd", 0.0, 1.0),
    "thermal_stress_proxy": ("Canopy Stress Proxy (from VARI/NDMI)", "inferno", 0.0, 1.0),
}


def init_ee(project_id: str | None = None) -> None:
    proj = project_id or os.getenv("GOOGLE_CLOUD_PROJECT") or os.getenv("EE_PROJECT")
    try:
        if proj:
            ee.Initialize(project=proj)
        else:
            ee.Initialize()
    except Exception as exc:
        raise RuntimeError(
            "Google Earth Engine authentication or Cloud Project ID required. "
            "Run `earthengine authenticate` or supply --project <GCP_PROJECT_ID>. "
            f"Original error: {exc}"
        ) from exc


def baramati_polygon(lat: float = BARAMATI_LAT, lon: float = BARAMATI_LON) -> ee.Geometry:
    """Create a 240 m x 160 m rectangular field polygon centered at Baramati coordinates."""
    # ~111320 m per deg lat; cos(lat) for lon
    d_lat = (GRID_ROWS * CELL_M / 2.0) / 111320.0
    d_lon = (GRID_COLS * CELL_M / 2.0) / (111320.0 * np.cos(np.radians(lat)))
    return ee.Geometry.Rectangle([lon - d_lon, lat - d_lat, lon + d_lon, lat + d_lat])


def mask_s2_sr(image: ee.Image) -> ee.Image:
    """Mask clouds, cloud shadows, and saturated pixels using SCL + QA60."""
    scl = image.select("SCL")
    # Keep vegetation (4), bare soil (5), water (6), unclassified (7) -> exclude shadows(3), clouds(8,9,10), snow(11)
    scl_mask = scl.eq(4).Or(scl.eq(5)).Or(scl.eq(6)).Or(scl.eq(7))
    qa = image.select("QA60")
    cloud_bit = 1 << 10
    cirrus_bit = 1 << 11
    qa_mask = qa.bitwiseAnd(cloud_bit).eq(0).And(qa.bitwiseAnd(cirrus_bit).eq(0))
    return image.updateMask(scl_mask.And(qa_mask)).divide(10000.0)


def fetch_sentinel2_grids(lat: float, lon: float, days: int) -> tuple[dict[str, np.ndarray], dict[str, Any]]:
    roi = baramati_polygon(lat, lon)
    end_dt = datetime.now(timezone.utc)
    start_dt = end_dt - timedelta(days=days)

    collection = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(roi)
        .filterDate(start_dt.strftime("%Y-%m-%d"), end_dt.strftime("%Y-%m-%d"))
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 25))
    )
    count = collection.size().getInfo()
    if count == 0:
        raise RuntimeError(f"No cloud-filtered Sentinel-2 scenes found in last {days} days for ({lat}, {lon})")

    latest = collection.sort("system:time_start", False).first()
    scene_meta = {
        "scene_id": latest.get("system:index").getInfo(),
        "cloud_pct": latest.get("CLOUDY_PIXEL_PERCENTAGE").getInfo(),
        "time_utc": datetime.fromtimestamp(latest.get("system:time_start").getInfo() / 1000.0, tz=timezone.utc).isoformat(),
        "scenes_found": count,
    }

    masked = mask_s2_sr(latest).select(["B4", "B3", "B2", "B8", "B5", "B11"])

    # Sample an exact 8x12 regular grid inside ROI
    bounds = roi.bounds().coordinates().getInfo()[0]
    lons = [pt[0] for pt in bounds]
    lats = [pt[1] for pt in bounds]
    lon_min, lon_max = min(lons), max(lons)
    lat_min, lat_max = min(lats), max(lats)

    lon_centers = np.linspace(lon_min, lon_max, GRID_COLS, endpoint=False) + (lon_max - lon_min) / (2 * GRID_COLS)
    lat_centers = np.linspace(lat_max, lat_min, GRID_ROWS, endpoint=False) - (lat_max - lat_min) / (2 * GRID_ROWS)

    features = []
    for r_idx, la in enumerate(lat_centers):
        for c_idx, lo in enumerate(lon_centers):
            features.append(ee.Feature(ee.Geometry.Point([float(lo), float(la)]), {"row": r_idx, "col": c_idx}))
    fc = ee.FeatureCollection(features)

    sampled = masked.sampleRegions(collection=fc, scale=CELL_M, geometries=False).getInfo()

    bands = {b: np.full((GRID_ROWS, GRID_COLS), np.nan, dtype=float) for b in ("B4", "B3", "B2", "B8", "B5", "B11")}
    for feat in sampled.get("features", []):
        props = feat["properties"]
        r_idx, c_idx = int(props["row"]), int(props["col"])
        for b in bands:
            val = props.get(b)
            if val is not None:
                bands[b][r_idx, c_idx] = float(np.clip(val, 0.0, 1.0))

    valid = np.logical_and.reduce([np.isfinite(bands[b]) for b in bands])
    idx = compute_spectral_indices(
        red=bands["B4"],
        green=bands["B3"],
        blue=bands["B2"],
        nir=bands["B8"],
        rededge=bands["B5"],
        swir=bands["B11"],
        valid=valid,
    )

    # Derive companion display layers expected by capsicum_twin/assets/maps/
    ndmi_clean = np.nan_to_num(idx["ndmi"], nan=0.0)
    ndvi_clean = np.nan_to_num(idx["ndvi"], nan=0.3)
    vari_clean = np.nan_to_num(idx["vari"], nan=0.0)

    idx["water_vwc"] = np.clip(0.22 + 0.18 * ndmi_clean, 0.08, 0.42)
    idx["water_stress"] = np.clip(0.55 - 0.8 * ndmi_clean, 0.0, 1.0)
    idx["vigor_stress_proxy"] = np.clip(1.0 - ndvi_clean, 0.0, 1.0)
    idx["thermal_stress_proxy"] = np.clip(0.5 - 0.5 * (vari_clean + ndmi_clean), 0.0, 1.0)
    return idx, scene_meta


def render_overlay_png(grid: np.ndarray, name: str, out_file: Path, subtitle: str) -> None:
    title, cmap, vmin, vmax = INDEX_SPECS[name]
    fig = plt.figure(figsize=(PNG_WIDTH / 100.0, PNG_HEIGHT / 100.0), dpi=100)
    ax = fig.add_axes([0.08, 0.12, 0.75, 0.74])
    im = ax.imshow(grid, cmap=cmap, vmin=vmin, vmax=vmax, interpolation="nearest", aspect="auto")
    ax.set_title(f"{title}\n{subtitle}", fontsize=10, fontweight="bold", pad=8)
    ax.set_xlabel("Grid Column (20 m Sentinel-2 pixels)", fontsize=8)
    ax.set_ylabel("Grid Row", fontsize=8)
    ax.set_xticks(range(GRID_COLS))
    ax.set_yticks(range(GRID_ROWS))
    ax.tick_params(labelsize=7)
    cax = fig.add_axes([0.85, 0.12, 0.035, 0.74])
    cbar = fig.colorbar(im, cax=cax)
    cbar.ax.tick_params(labelsize=7)

    tmp_path = out_file.with_suffix(".tmp.png")
    fig.savefig(tmp_path, dpi=100)
    plt.close(fig)

    # Guarantee exact 690x515 RGB PNG (color_type=2, no alpha channel) matching capsicum_twin/assets/maps/
    with Image.open(tmp_path) as img:
        rgb = img.convert("RGB").resize((PNG_WIDTH, PNG_HEIGHT), Image.Resampling.LANCZOS)
        rgb.save(out_file, format="PNG")
    tmp_path.unlink(missing_ok=True)


def export_maps(grids: dict[str, np.ndarray], scene_meta: dict[str, Any], out_dir: Path, lat: float, lon: float) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    serializable_layers = {}
    for layer_name, arr in grids.items():
        clean = np.where(np.isfinite(arr), np.round(arr, 4), None).tolist()
        serializable_layers[layer_name] = clean

    grid_doc = {
        "coordinate_system": f"WGS84 Baramati sample ({lat:.4f}, {lon:.4f}) resampled to {GRID_ROWS}x{GRID_COLS} grid",
        "rows": GRID_ROWS,
        "cols": GRID_COLS,
        "cell_m": CELL_M,
        "data_status": f"COPERNICUS/S2_SR_HARMONIZED scene {scene_meta['scene_id']} ({scene_meta['time_utc']})",
        "scene_metadata": scene_meta,
        "layers": serializable_layers,
    }
    (out_dir / "grid.json").write_text(json.dumps(grid_doc, indent=2), encoding="utf-8")

    subtitle = f"Baramati ({lat:.2f}N, {lon:.2f}E) | Sentinel-2 {scene_meta['time_utc'][:10]}"
    for layer_name, arr in grids.items():
        render_overlay_png(arr, layer_name, out_dir / f"{layer_name}.png", subtitle)


def main() -> None:
    parser = argparse.ArgumentParser(description="Export Sentinel-2 spectral maps via Google Earth Engine")
    parser.add_argument("--project", default=None, help="Google Cloud Project ID registered for Earth Engine")
    parser.add_argument("--lat", type=float, default=BARAMATI_LAT)
    parser.add_argument("--lon", type=float, default=BARAMATI_LON)
    parser.add_argument("--days", type=int, default=60, help="Lookback window in days")
    parser.add_argument("--out-dir", type=Path, default=ROOT / "capsicum_twin" / "assets" / "maps")
    parser.add_argument("--check-auth", action="store_true", help="Only verify Earth Engine initialization")
    args = parser.parse_args()

    init_ee(args.project)
    if args.check_auth:
        print("Google Earth Engine initialized successfully.")
        return

    grids, meta = fetch_sentinel2_grids(args.lat, args.lon, args.days)
    export_maps(grids, meta, args.out_dir, args.lat, args.lon)
    print(f"Exported grid.json and {len(grids)} PNG overlays to {args.out_dir} (scene={meta['scene_id']})")


if __name__ == "__main__":
    main()
