"""Realistic multi-crop IoT, Weather, and Spore-Cam telemetry simulator."""
from __future__ import annotations

import io
import math
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
from PIL import Image, ImageDraw

from app.config_loader import load_crop_config, load_farms
from app.contract import Telemetry
from app.engine import calc_vpd

TZ = ZoneInfo("Asia/Kolkata")


def generate_spore_cam_image(scenario: str = "normal", crop: str = "tomato") -> bytes:
    """Synthesize a realistic leaf/petal Spore-Cam close-up PNG for local CV testing."""
    rng = np.random.default_rng(abs(hash((scenario, crop))) % 2**31)
    img = Image.new("RGB", (256, 256), (34, 52, 34))
    draw = ImageDraw.Draw(img)

    # Draw leaf/petal silhouette
    if crop == "gerbera" and scenario == "spore_outbreak":
        # Petal + center disc
        for a in range(0, 360, 20):
            rad = math.radians(a)
            x1, y1 = 128 + 95 * math.cos(rad), 128 + 95 * math.sin(rad)
            draw.line([(128, 128), (x1, y1)], fill=(215, 70, 95), width=14)
        draw.ellipse((98, 98, 158, 158), fill=(85, 58, 36))
    else:
        draw.polygon([(128, 22), (218, 86), (204, 198), (128, 236), (52, 198), (38, 86)], fill=(54, 132, 62))
        draw.line([(128, 26), (128, 230)], fill=(86, 162, 82), width=4)
        for y_off in (70, 115, 160):
            draw.line([(128, y_off), (68, y_off + 28)], fill=(78, 150, 76), width=2)
            draw.line([(128, y_off), (188, y_off + 28)], fill=(78, 150, 76), width=2)

    # Inject realistic pathology depending on scenario
    if scenario in ("monsoon_blight", "spore_outbreak"):
        for _ in range(18):
            cx, cy = int(rng.integers(60, 196)), int(rng.integers(55, 205))
            r = int(rng.integers(6, 18))
            draw.ellipse((cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3), fill=(185, 165, 58))
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(68, 42, 28))
    elif scenario == "powdery_mildew":
        for _ in range(22):
            cx, cy = int(rng.integers(65, 190)), int(rng.integers(60, 195))
            r = int(rng.integers(5, 13))
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(228, 228, 232))
    elif scenario == "heatwave":
        for _ in range(10):
            cx, cy = int(rng.integers(70, 185)), int(rng.integers(65, 190))
            r = int(rng.integers(7, 15))
            draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(196, 174, 62))

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def generate_telemetry_packet(
    field_id: str,
    scenario: str = "normal",
    ts: datetime | None = None,
    hour_override: float | None = None,
    seed: int | None = None,
) -> Telemetry:
    """Generate a physically consistent IoT + weather + Spore-Cam + spatial-node telemetry packet."""
    farms = load_farms()
    if field_id not in farms:
        raise ValueError(f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    crop, system = farm["crop"], farm["system"]
    cfg = load_crop_config(crop, system)
    clim = cfg["climate"]
    sreq = cfg["soil_requirements"]

    now = ts or datetime.now(timezone.utc)
    local_dt = now.astimezone(TZ)
    hr = hour_override if hour_override is not None else (local_dt.hour + local_dt.minute / 60.0)
    rng = np.random.default_rng(seed if seed is not None else int(now.timestamp() * 100) % 2**31)

    # Diurnal temperature & radiation curve (peak at 14:00, min at 05:00)
    diurnal = 0.5 * (1.0 - math.cos(2.0 * math.pi * (hr - 5.0) / 24.0))
    t_min_base = float(np.mean(clim["night_temp_opt_c"]))
    t_max_base = float(np.mean(clim["day_temp_opt_c"]))
    rh_base = float(np.mean(clim["rh_opt_pct"]))

    temp = t_min_base + (t_max_base - t_min_base) * diurnal + float(rng.normal(0, 0.4))
    rh = rh_base + 12.0 * (1.0 - diurnal) - 8.0 * diurnal + float(rng.normal(0, 1.5))
    solar = max(0.0, 780.0 * math.sin(math.pi * max(0.0, hr - 6.0) / 12.0)) if 6.0 <= hr <= 18.0 else 0.0
    if system == "greenhouse":
        solar *= 0.68  # polyhouse cladding & shade net transmission
    par = round(solar * 2.05, 1)
    co2 = round((720.0 - 160.0 * diurnal if system == "greenhouse" else 418.0) + float(rng.normal(0, 12)), 1)

    vwc15 = farm["fc"] - 0.18 * (farm["fc"] - farm["pwp"]) + float(rng.normal(0, 0.008))
    vwc30 = farm["fc"] - 0.12 * (farm["fc"] - farm["pwp"]) + float(rng.normal(0, 0.006))
    root_ec = float(np.mean(sreq["ec_opt_ds_m"])) + float(rng.normal(0, 0.08))
    root_ph = float(np.mean(sreq["ph_opt"])) + float(rng.normal(0, 0.08))
    leaf_wet_hours = 2.0
    botrytis_h = 2.0
    late_blight_h = 1.0
    rh85_h = 3.0
    spore_cnt = float(rng.uniform(40, 140))
    lesion_pct = 0.6
    spore_cls = "none"
    crown_wet = False
    rain_mm = 0.0

    # Apply realistic agronomic stress scenarios
    if scenario == "heatwave":
        temp += 8.5
        rh -= 24.0
        vwc15 -= 0.07
        vwc30 -= 0.05
    elif scenario in ("monsoon_blight", "spore_outbreak"):
        temp = 20.5 + float(rng.normal(0, 0.8))
        rh = 92.5 + float(rng.normal(0, 1.5))
        leaf_wet_hours = 13.0
        botrytis_h = 11.0
        late_blight_h = 12.0
        rh85_h = 13.0
        spore_cnt = 680.0 + float(rng.uniform(50, 220))
        lesion_pct = 8.4 if scenario == "spore_outbreak" else 3.8
        spore_cls = "Botrytis_cinerea" if crop == "gerbera" else ("Phytophthora_infestans" if crop == "tomato" else "Phytophthora_capsici")
        if crop == "gerbera":
            crown_wet = True
        if system == "open_field":
            rain_mm = 24.0
            vwc15 = farm["saturation_vwc"] - 0.01
    elif scenario == "drought_stress":
        vwc15 = farm["pwp"] + 0.015
        vwc30 = farm["pwp"] + 0.025
        temp += 3.0
        rh -= 12.0
    elif scenario == "salinity_spike":
        root_ec = sreq["ec_max_ds_m"] + 0.55
        root_ph = sreq["ph_opt"][1] + 0.9
    elif scenario == "sensor_fault":
        # Simulate disconnected root probe & PAR sensor (null values, never coerced to 0)
        vwc15 = None
        vwc30 = None
        root_ec = None
        par = None

    temp = round(float(np.clip(temp, 5.0, 46.0)), 2)
    rh = round(float(np.clip(rh, 18.0, 99.0)), 1)
    vwc15 = round(float(np.clip(vwc15, 0.05, 0.82)), 4) if vwc15 is not None else None
    vwc30 = round(float(np.clip(vwc30, 0.05, 0.82)), 4) if vwc30 is not None else None
    root_ec = round(float(np.clip(root_ec, 0.2, 6.0)), 2) if root_ec is not None else None
    root_ph = round(float(np.clip(root_ph, 4.2, 8.8)), 2)

    planted = date.fromisoformat(farm["transplant_date"])
    dat = max(1, (local_dt.date() - planted).days)
    yday = local_dt.date() - timedelta(days=1)
    if yday < planted:
        yday = planted

    # Biometrics consistent with DAT
    prog = min(1.0, dat / max(60, cfg["cycle_days"] * 0.65))
    area = farm["area_m2"]
    width_m = round(math.sqrt(area * 1.5), 1)
    height_m = round(area / width_m, 1)

    spatial_nodes = []
    for idx, (fx, fy) in enumerate([(0.15, 0.22), (0.50, 0.22), (0.85, 0.22), (0.15, 0.78), (0.50, 0.78), (0.85, 0.78)], start=1):
        spatial_nodes.append(
            {
                "node_id": f"{farm['devices'][0]}-S{idx}",
                "x_m": round(fx * width_m, 2),
                "y_m": round(fy * height_m, 2),
                "air_temp_c": round(temp + (fx - 0.5) * 2.2 + float(rng.normal(0, 0.25)), 2),
                "rh_pct": round(float(np.clip(rh - (fx - 0.5) * 6.5, 18.0, 99.0)), 1),
                "soil_vwc": round(float(np.clip(vwc15 - (fx - 0.5) * 0.04, 0.05, 0.80)), 4) if vwc15 is not None else None,
                "root_ec_ds_m": round(root_ec + (fx - 0.5) * 0.25, 2) if root_ec is not None else None,
                "par_umol_m2_s": round(max(0.0, par * (1.0 - 0.08 * fy)), 1) if par is not None else None,
            }
        )

    biometrics: dict[str, Any] = {
        "canopy_height_cm": round(18.0 + (28.0 if crop == "gerbera" else 145.0) * prog, 1),
    }
    if crop == "gerbera":
        biometrics.update(
            leaves_per_plant=int(6 + 18 * prog),
            buds_per_plant=int(1 + 5 * prog),
            open_flowers_per_plant=int(4 * prog) if dat > 60 else 0,
            stem_length_cm=round(35.0 + 18.0 * prog, 1),
            flower_diameter_cm=round(8.5 + 2.5 * prog, 1),
        )
    else:
        biometrics["fruit_load_per_plant"] = round(32.0 * prog, 1) if dat > 35 else 0.0

    payload = {
        "schema_version": "2.0",
        "crop": crop,
        "system": system,
        "media": farm.get("media", "soil"),
        "event_id": uuid.uuid4().hex,
        "device_id": farm["devices"][0],
        "field_id": field_id,
        "timestamp": now.isoformat(),
        "air_temp_c": temp,
        "rh_pct": rh,
        "par_umol_m2_s": par,
        "co2_ppm": co2,
        "solar_radiation_w_m2": round(solar, 1),
        "wind_speed_m_s": 0.4 if system == "greenhouse" else 2.3,
        "rain_mm_hr": rain_mm / 4.0 if rain_mm else 0.0,
        "soil_vwc_15": vwc15,
        "soil_vwc_30": vwc30,
        "soil_temp_c": round(temp - 2.5, 2),
        "root_ec_ds_m": root_ec,
        "root_ph": root_ph,
        "feed_ec_ds_m": round(root_ec - 0.15, 2) if root_ec is not None else None,
        "feed_ph": round(root_ph - 0.1, 2),
        "drain_fraction": 0.20 if farm.get("media") == "cocopeat" else None,
        "leaf_temp_c": round(temp + (1.2 if scenario == "drought_stress" else -0.6), 2),
        "leaf_wet": rh >= 85.0 or leaf_wet_hours >= 8.0,
        "crown_wet": crown_wet,
        **biometrics,
        "daily": {
            "day": str(yday),
            "tmin_c": round(t_min_base + (4.0 if scenario == "heatwave" else 0.0), 1),
            "tmax_c": round(max(t_min_base + 2.0, temp + 1.5), 1),
            "coverage_pct": 100.0,
            "leaf_wet_hours": leaf_wet_hours,
            "wet_mean_temp_c": round(temp - 1.5, 1) if leaf_wet_hours > 0 else None,
            "rh85_hours": rh85_h,
            "botrytis_conducive_hours": botrytis_h,
            "late_blight_consecutive_hours": late_blight_h,
            "radiation_mj_m2": round(16.5 if system == "greenhouse" else 22.0, 2),
            "mean_day_vpd_kpa": round(calc_vpd(temp, rh), 3),
            "dli_mol_m2": round(17.5 if system == "greenhouse" else 24.5, 1),
            "eto_mm": 4.4 if system == "open_field" else None,
            "effective_rain_mm": rain_mm if system == "open_field" else None,
        },
        "spore_cam": {
            "camera_id": farm["devices"][1] if len(farm["devices"]) > 1 else f"{field_id}-cam",
            "captured_at": now.isoformat(),
            "spore_count_m3": round(spore_cnt, 1),
            "dominant_spore_class": spore_cls,
            "foliar_lesion_pct": lesion_pct,
            "canopy_thermal_delta_c": 1.6 if scenario == "drought_stress" else (-0.4 if scenario == "normal" else 0.9),
            "image_ref": f"/api/v1/spore-cam/sample/{field_id}?scenario={scenario}",
            "cv_confidence": 0.89 if spore_cls != "none" else 0.93,
        },
        "spatial_nodes": spatial_nodes,
    }
    return Telemetry.model_validate(payload)
