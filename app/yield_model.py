"""Yield prediction, interpretable yield equations, and production optimization engine."""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from scipy.optimize import minimize

from .config_loader import load_crop_config

ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "ml" / "artifacts"

FEATURES = [
    "mean_day_temp_c",
    "mean_vpd_kpa",
    "dli_mol_m2",
    "co2_ppm",
    "soil_ph",
    "root_ec_ds_m",
    "water_stress_ks",
    "npk_adequacy_ratio",
    "disease_pressure_idx",
]


@lru_cache(maxsize=1)
def _load_equations() -> dict[str, Any]:
    path = ART_DIR / "yield_equations.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _load_models() -> dict[str, Any]:
    path = ART_DIR / "yield_models.joblib"
    if not path.exists():
        return {}
    return joblib.load(path)


def predict_yield(
    crop: str,
    system: str,
    mean_day_temp_c: float,
    mean_vpd_kpa: float,
    dli_mol_m2: float,
    co2_ppm: float,
    soil_ph: float,
    root_ec_ds_m: float,
    water_stress_ks: float = 0.95,
    npk_adequacy_ratio: float = 1.0,
    disease_pressure_idx: float = 0.05,
    area_m2: float = 1000.0,
) -> dict[str, Any]:
    """Predict crop yield and marketable quality using validated ML models + equation metadata."""
    cfg = load_crop_config(crop, system)
    key = f"{crop}_{system}"
    models = _load_models()
    eqs = _load_equations()

    x = np.array(
        [[
            mean_day_temp_c,
            mean_vpd_kpa,
            dli_mol_m2,
            co2_ppm,
            soil_ph,
            root_ec_ds_m,
            water_stress_ks,
            npk_adequacy_ratio,
            disease_pressure_idx,
        ]],
        dtype=float,
    )

    if key in models:
        pred_y = float(np.clip(models[key]["yield_model"].predict(x)[0], 0.0, None))
        pred_mkt = float(np.clip(models[key]["marketable_model"].predict(x)[0], 30.0, 98.0))
        model_status = "validated_benchmark_gbr"
    else:
        bench = cfg["yield_benchmark"]
        pred_y = float(bench["optimal_stems_m2_yr"] if crop == "gerbera" else bench["optimal_t_ha"]) * 0.85
        pred_mkt = float(bench["marketable_fraction_ref"] * 100.0)
        model_status = "mechanistic_fallback"

    eq_info = eqs.get(key, {})
    bench = cfg["yield_benchmark"]

    if crop == "gerbera":
        total_stems_yr = round(pred_y * area_m2, 0)
        marketable_stems_yr = round(total_stems_yr * (pred_mkt / 100.0), 0)
        flowers_per_plant = round(pred_y / max(1.0, cfg["plant_density_m2"]), 1)
        output_summary = {
            "predicted_yield": round(pred_y, 1),
            "unit": "stems/m2/year",
            "flowers_per_plant_yr": flowers_per_plant,
            "total_stems_for_area_yr": int(total_stems_yr),
            "marketable_stems_for_area_yr": int(marketable_stems_yr),
            "predicted_grade_a_marketable_pct": round(pred_mkt, 1),
            "benchmark_optimal": bench["optimal_stems_m2_yr"],
        }
    else:
        kg_m2 = round(pred_y / 10.0, 2)  # 10 t/ha = 1 kg/m2
        total_kg = round(kg_m2 * area_m2, 1)
        marketable_kg = round(total_kg * (pred_mkt / 100.0), 1)
        output_summary = {
            "predicted_yield": round(pred_y, 2),
            "unit": "t/ha",
            "kg_per_m2": kg_m2,
            "total_kg_for_area": total_kg,
            "marketable_kg_for_area": marketable_kg,
            "predicted_marketable_pct": round(pred_mkt, 1),
            "benchmark_optimal": bench["optimal_t_ha"],
        }

    return {
        "crop": crop,
        "system": system,
        "model_status": model_status,
        "prediction": output_summary,
        "yield_equation": eq_info.get("linear_equation_str"),
        "feature_sensitivities": eq_info.get("standardized_sensitivities"),
        "validation_metrics": eq_info.get("gbr_metrics"),
        "provenance": eq_info.get("provenance", "mechanistic_fallback"),
    }


def optimize_production_conditions(
    crop: str,
    system: str,
    current_params: dict[str, float],
    area_m2: float = 1000.0,
) -> dict[str, Any]:
    """Find optimal controllable setpoints to maximize predicted yield and quantify gain."""
    cfg = load_crop_config(crop, system)
    clim = cfg["climate"]
    sreq = cfg["soil_requirements"]
    key = f"{crop}_{system}"
    models = _load_models()

    cur_vec = np.array([float(current_params[f]) for f in FEATURES], dtype=float)
    cur_res = predict_yield(crop, system, **{f: float(current_params[f]) for f in FEATURES}, area_m2=area_m2)
    cur_y = cur_res["prediction"]["predicted_yield"]

    # Controllable bounds depend on greenhouse vs open field
    if system == "greenhouse":
        bounds = [
            tuple(clim["day_temp_opt_c"]),
            tuple(clim["vpd_opt_kpa"]),
            (clim["dli_opt_mol_m2"][0], clim["dli_opt_mol_m2"][1]),
            (clim["co2_opt_ppm"][0], clim["co2_opt_ppm"][1]),
            tuple(sreq["ph_opt"]),
            tuple(sreq["ec_opt_ds_m"]),
            (0.92, 1.0),
            (0.95, 1.08),
            (0.0, 0.03),
        ]
    else:
        # In open field, climate/CO2/DLI are mostly ambient; optimize irrigation (Ks), pH, EC, NPK, and IPM
        bounds = [
            (max(clim["day_temp_opt_c"][0], cur_vec[0] - 1.5), min(clim["day_temp_opt_c"][1], cur_vec[0] + 1.5)),
            (max(0.45, cur_vec[1] - 0.15), min(1.4, cur_vec[1] + 0.15)),
            (cur_vec[2], cur_vec[2]),
            (cur_vec[3], cur_vec[3]),
            tuple(sreq["ph_opt"]),
            tuple(sreq["ec_opt_ds_m"]),
            (0.90, 1.0),
            (0.95, 1.05),
            (0.0, max(0.04, cur_vec[8] * 0.35)),
        ]

    if key in models:
        mdl = models[key]["yield_model"]
        # Use smooth Nelder-Mead / Powell over clipped bounds because tree models are piecewise flat
        grid_candidates = [cur_vec.copy()]
        mid_opt = np.array([(lo + hi) / 2.0 for lo, hi in bounds])
        grid_candidates.append(mid_opt)
        upper_opt = np.array([
            float(np.mean(clim["day_temp_opt_c"])),
            float(np.mean(clim["vpd_opt_kpa"])),
            bounds[2][1],
            bounds[3][1],
            float(np.mean(sreq["ph_opt"])),
            float(np.mean(sreq["ec_opt_ds_m"])),
            1.0,
            1.02,
            bounds[8][0],
        ])
        grid_candidates.append(upper_opt)

        def _obj(v: np.ndarray) -> float:
            vc = np.array([np.clip(v[i], bounds[i][0], bounds[i][1]) for i in range(len(FEATURES))])
            return -float(mdl.predict(vc.reshape(1, -1))[0])

        best_x = min(grid_candidates, key=_obj)
        res = minimize(_obj, best_x, method="Powell", options={"maxiter": 120})
        opt_vec = np.array([np.clip(res.x[i], bounds[i][0], bounds[i][1]) for i in range(len(FEATURES))])
    else:
        opt_vec = np.array([(lo + hi) / 2.0 for lo, hi in bounds])

    opt_dict = {f: round(float(opt_vec[i]), 3) for i, f in enumerate(FEATURES)}
    opt_res = predict_yield(crop, system, **opt_dict, area_m2=area_m2)
    opt_y = opt_res["prediction"]["predicted_yield"]

    changes = []
    labels = {
        "mean_day_temp_c": ("Day Temp", "°C"),
        "mean_vpd_kpa": ("VPD", "kPa"),
        "dli_mol_m2": ("Light DLI", "mol/m²/d"),
        "co2_ppm": ("Canopy CO2", "ppm"),
        "soil_ph": ("Root pH", ""),
        "root_ec_ds_m": ("Root EC", "dS/m"),
        "water_stress_ks": ("Water Adequacy (Ks)", ""),
        "npk_adequacy_ratio": ("NPK Adequacy", ""),
        "disease_pressure_idx": ("Disease Pressure", ""),
    }
    for i, f in enumerate(FEATURES):
        delta = opt_vec[i] - cur_vec[i]
        if abs(delta) >= (0.05 if f in ("water_stress_ks", "npk_adequacy_ratio", "disease_pressure_idx", "mean_vpd_kpa") else 0.4):
            lbl, unit = labels[f]
            changes.append(
                {
                    "parameter": f,
                    "label": lbl,
                    "current": round(float(cur_vec[i]), 2),
                    "recommended": round(float(opt_vec[i]), 2),
                    "unit": unit,
                }
            )

    gain_pct = round(100.0 * (opt_y - cur_y) / max(1e-6, cur_y), 1)
    return {
        "crop": crop,
        "system": system,
        "current_yield": cur_res["prediction"]["predicted_yield"],
        "optimized_yield": opt_y,
        "unit": cur_res["prediction"]["unit"],
        "projected_gain_pct": max(0.0, gain_pct),
        "recommended_adjustments": changes,
        "optimized_profile": opt_dict,
    }
