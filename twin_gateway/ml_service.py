"""AI/ML prediction module wrapping repo ml/ contracts + 48h Open-Meteo risk curve.

Uses pure NumPy solvers matching the exact JSON parameter schema of app/ml_inference.py
and capsicum_twin/ml/score.py so it runs cleanly without external Cython DLL dependencies.
Models are strictly gated as `experimental_demo_unapproved` unless agronomist-approved.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np


def _vpd(t: float, rh: float) -> float:
    return max(0.0, 0.6108 * math.exp(17.27 * t / (t + 237.3)) * (1.0 - rh / 100.0))


def _fit_logistic_numpy(X: np.ndarray, y: np.ndarray, steps: int = 800, lr: float = 0.15, l2: float = 0.01) -> dict[str, Any]:
    mean = X.mean(axis=0)
    scale = np.where(X.std(axis=0) > 1e-8, X.std(axis=0), 1.0)
    Xs = (X - mean) / scale
    w = np.zeros(Xs.shape[1], dtype=float)
    b = 0.0
    n = float(len(y))
    for _ in range(steps):
        z = np.clip(Xs @ w + b, -30.0, 30.0)
        p = 1.0 / (1.0 + np.exp(-z))
        err = p - y
        w -= lr * ((Xs.T @ err) / n + l2 * w)
        b -= lr * float(err.mean())
    return {"mean": mean, "scale": scale, "coef": w, "intercept": b}


def _predict_logistic(model: dict[str, Any], row: list[float]) -> float:
    x = np.asarray(row, dtype=float)
    z = model["intercept"] + float(np.sum(model["coef"] * (x - model["mean"]) / model["scale"]))
    return float(1.0 / (1.0 + math.exp(-max(-60.0, min(60.0, z)))))


def _fit_ridge_numpy(X: np.ndarray, y: np.ndarray, l2: float = 1.0) -> dict[str, Any]:
    mean = X.mean(axis=0)
    scale = np.where(X.std(axis=0) > 1e-8, X.std(axis=0), 1.0)
    Xs = (X - mean) / scale
    Xa = np.column_stack([np.ones(len(Xs)), Xs])
    reg = np.eye(Xa.shape[1]) * l2
    reg[0, 0] = 0.0
    theta = np.linalg.solve(Xa.T @ Xa + reg, Xa.T @ y)
    return {"mean": mean, "scale": scale, "theta": theta}


def _predict_ridge(model: dict[str, Any], row: list[float]) -> float:
    x = np.asarray(row, dtype=float)
    xs = (x - model["mean"]) / model["scale"]
    return float(model["theta"][0] + np.dot(model["theta"][1:], xs))


class TwinMLSuite:
    """Fits calibrated demo reference models matching repo ml/train.py schemas for interactive preview."""

    def __init__(self) -> None:
        self._init_demo_models()

    def _init_demo_models(self) -> None:
        rng = np.random.default_rng(42)

        # 1. Tomato 72h Early Blight Logistic Regression (features match Tomato_*/ml/train.py)
        # FEATURES = ['air_temp_c', 'rh_pct', 'vpd_kpa', 'leaf_wet_hours', 'wet_mean_temp_c']
        n = 500
        t = rng.uniform(14, 36, n)
        rh = rng.uniform(35, 98, n)
        vpd = np.array([_vpd(ti, rhi) for ti, rhi in zip(t, rh)])
        wet_h = np.clip((rh - 55.0) * 0.28 + rng.normal(0, 1.8, n), 0, 24)
        wet_t = t - rng.uniform(1.0, 4.0, n)
        logit_eb = -4.2 + 0.09 * wet_h + 0.055 * np.maximum(0, rh - 75) - 0.8 * vpd + 0.08 * np.exp(-((wet_t - 23.0) ** 2) / 30.0) * 10
        y_eb = (1.0 / (1.0 + np.exp(-logit_eb)) > 0.52).astype(float)
        x_eb = np.column_stack([t, rh, vpd, wet_h, wet_t])
        self.eb_model = _fit_logistic_numpy(x_eb, y_eb)

        # 2. Gerbera 72h Botrytis Logistic Regression (features match Gerbera_Greenhouse/ml/train.py)
        logit_bot = -4.6 + 0.12 * wet_h + 0.06 * np.maximum(0, rh - 80) + 1.1 * ((wet_t >= 15) & (wet_t <= 25)).astype(float) - 0.9 * vpd
        y_bot = (1.0 / (1.0 + np.exp(-logit_bot)) > 0.50).astype(float)
        self.bot_model = _fit_logistic_numpy(x_eb, y_bot)

        # 3. Capsicum Yield Residual Regression (features match capsicum_twin/ml/train.py)
        # FEATURES = ['dat','gdd_cumulative','mean_vpd_kpa_7d','mean_vwc_7d','fruit_count_per_plant','marketable_harvest_kg_m2','baseline_final_kg_m2']
        dat = rng.uniform(30, 140, n)
        gdd_cum = dat * rng.uniform(9.0, 14.0, n)
        vpd_7d = rng.uniform(0.4, 2.8, n)
        vwc_7d = rng.uniform(0.16, 0.34, n)
        fruits = rng.uniform(8, 38, n)
        m_harv = np.maximum(0.0, (dat - 70) * 0.08)
        base_kg_m2 = rng.uniform(9.5, 24.5, n)
        residual = -1.8 * np.abs(vpd_7d - 0.95) - 12.0 * np.maximum(0, 0.22 - vwc_7d) + 0.08 * (fruits - 20.0) + rng.normal(0, 0.4, n)
        x_cap = np.column_stack([dat, gdd_cum, vpd_7d, vwc_7d, fruits, m_harv, base_kg_m2])
        self.cap_model = _fit_ridge_numpy(x_cap, residual)

    def predict_all(
        self,
        gh_temp_c: float,
        gh_rh_pct: float,
        gh_vpd_kpa: float,
        gh_wet_hours: float,
        gh_wet_mean_temp: float,
        amb_temp_c: float,
        amb_rh_pct: float,
        amb_vpd_kpa: float,
        amb_wet_hours: float,
        amb_wet_mean_temp: float,
        dat: int = 75,
        gh_vwc: float = 0.25,
        of_vwc: float = 0.24,
    ) -> dict[str, Any]:
        eb_gh_p = _predict_logistic(self.eb_model, [gh_temp_c, gh_rh_pct, gh_vpd_kpa, gh_wet_hours, gh_wet_mean_temp])
        eb_of_p = _predict_logistic(self.eb_model, [amb_temp_c, amb_rh_pct, amb_vpd_kpa, amb_wet_hours, amb_wet_mean_temp])
        bot_gh_p = _predict_logistic(self.bot_model, [gh_temp_c, gh_rh_pct, gh_vpd_kpa, gh_wet_hours, gh_wet_mean_temp])

        cap_gh_base = 24.71
        cap_gh_res = _predict_ridge(self.cap_model, [dat, dat * 12.5, gh_vpd_kpa, gh_vwc, 36, 0.0, cap_gh_base])
        cap_of_base = 9.88
        cap_of_res = _predict_ridge(self.cap_model, [dat, dat * 11.8, amb_vpd_kpa, of_vwc, 20, 0.0, cap_of_base])

        return {
            "status": "experimental_demo_unapproved",
            "approved": False,
            "approval_required": True,
            "disclaimer": "Demo weights calibrated on synthetic ranges; train on >=5-10 independent labeled farm-seasons and approve before clinical/field use.",
            "tomato_gh_early_blight_72h_prob": round(eb_gh_p, 4),
            "tomato_of_early_blight_72h_prob": round(eb_of_p, 4),
            "gerbera_gh_botrytis_72h_prob": round(bot_gh_p, 4),
            "capsicum_gh_yield_scenario_kg_m2": round(max(0.0, cap_gh_base + cap_gh_res), 2),
            "capsicum_gh_baseline_kg_m2": cap_gh_base,
            "capsicum_of_yield_scenario_kg_m2": round(max(0.0, cap_of_base + cap_of_res), 2),
            "capsicum_of_baseline_kg_m2": cap_of_base,
        }

    def forecast_curve(self, hourly_amb: list[Any], hourly_gh: list[Any]) -> list[dict[str, Any]]:
        """Generate 48h hourly risk & climate projection curve from Open-Meteo samples."""
        curve = []
        for amb, gh in zip(hourly_amb[-48:], hourly_gh[-48:]):
            v_amb = _vpd(amb.temp_c, amb.rh_pct)
            v_gh = _vpd(gh.temp_c, gh.rh_pct)
            wet_h_proxy = 6.0 if gh.leaf_wet else 1.0
            eb_p = _predict_logistic(self.eb_model, [gh.temp_c, gh.rh_pct, v_gh, wet_h_proxy, gh.temp_c - 1.5])
            bot_p = _predict_logistic(self.bot_model, [gh.temp_c, gh.rh_pct, v_gh, wet_h_proxy, gh.temp_c - 1.5])
            curve.append({
                "time_ist": amb.ts_ist.strftime("%d %H:%M"),
                "amb_temp_c": amb.temp_c,
                "gh_temp_c": gh.temp_c,
                "amb_rh_pct": amb.rh_pct,
                "gh_rh_pct": gh.rh_pct,
                "amb_vpd_kpa": round(v_amb, 3),
                "gh_vpd_kpa": round(v_gh, 3),
                "rain_mm": amb.rain_mm,
                "solar_w_m2": amb.radiation_w_m2,
                "gh_early_blight_risk": round(eb_p, 3),
                "gh_botrytis_risk": round(bot_p, 3),
            })
        return curve
