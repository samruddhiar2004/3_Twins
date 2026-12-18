"""Train and validate per-crop×system yield equations (Ridge polynomial) & HistGBR models."""
from __future__ import annotations

import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import PolynomialFeatures, StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "ml" / "data" / "yield_benchmark.csv"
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


def train_all() -> dict:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Missing dataset {DATA_PATH}. Run ml/generate_benchmark_data.py first.")
    df = pd.read_csv(DATA_PATH)
    ART_DIR.mkdir(parents=True, exist_ok=True)

    equations = {}
    gbr_models = {}
    report = {}

    for (crop, system), sub in df.groupby(["crop", "system"]):
        key = f"{crop}_{system}"
        X = sub[FEATURES].values
        y = sub["yield_value"].values
        groups = sub["group_id"].values

        tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=42).split(X, y, groups))

        # 1) Linear + Quadratic Response Surface (Ridge) -> explicit human-readable yield equation
        poly = PolynomialFeatures(degree=2, include_bias=False)
        scaler = StandardScaler()
        ridge = Ridge(alpha=2.5)
        X_tr_p = scaler.fit_transform(poly.fit_transform(X[tr]))
        X_te_p = scaler.transform(poly.transform(X[te]))
        ridge.fit(X_tr_p, y[tr])
        pred_eq = np.clip(ridge.predict(X_te_p), 0.0, None)

        # Also fit simple linear standardized weights for clear interpretability
        lin_pipe = Pipeline([("scaler", StandardScaler()), ("ridge", Ridge(alpha=1.0))])
        lin_pipe.fit(X[tr], y[tr])
        lin_coefs = dict(zip(FEATURES, [round(float(c), 3) for c in lin_pipe.named_steps["ridge"].coef_]))

        # 2) Non-linear Gradient Boosting Regressor for scenario optimization
        gbr = HistGradientBoostingRegressor(max_iter=180, l2_regularization=1.0, random_state=42)
        gbr.fit(X[tr], y[tr])
        pred_gbr = np.clip(gbr.predict(X[te]), 0.0, None)

        # Marketable % regressor
        ym = sub["marketable_pct"].values
        gbr_mkt = HistGradientBoostingRegressor(max_iter=120, l2_regularization=1.0, random_state=42)
        gbr_mkt.fit(X[tr], ym[tr])

        gbr_models[key] = {"yield_model": gbr, "marketable_model": gbr_mkt, "features": FEATURES}

        eq_metrics = {
            "r2": round(float(r2_score(y[te], pred_eq)), 4),
            "mae": round(float(mean_absolute_error(y[te], pred_eq)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(y[te], pred_eq))), 3),
        }
        gbr_metrics = {
            "r2": round(float(r2_score(y[te], pred_gbr)), 4),
            "mae": round(float(mean_absolute_error(y[te], pred_gbr)), 3),
            "rmse": round(float(np.sqrt(mean_squared_error(y[te], pred_gbr))), 3),
        }

        # Build explicit linear equation in original units for transparency
        sc = lin_pipe.named_steps["scaler"]
        rg = lin_pipe.named_steps["ridge"]
        raw_coefs = rg.coef_ / sc.scale_
        raw_intercept = float(rg.intercept_ - np.sum(rg.coef_ * sc.mean_ / sc.scale_))
        terms = [f"{raw_intercept:.2f}"]
        for feat, coef in zip(FEATURES, raw_coefs):
            sign = "+" if coef >= 0 else "-"
            terms.append(f"{sign} {abs(coef):.3f}*{feat}")

        equations[key] = {
            "crop": crop,
            "system": system,
            "unit": str(sub["yield_unit"].iloc[0]),
            "features": FEATURES,
            "linear_equation_str": "Y = " + " ".join(terms),
            "standardized_sensitivities": lin_coefs,
            "poly_metrics": eq_metrics,
            "gbr_metrics": gbr_metrics,
            "train_n": int(len(tr)),
            "test_n": int(len(te)),
            "provenance": "literature_calibrated_benchmark (grouped farm-season holdout)",
        }
        report[key] = {"poly": eq_metrics, "gbr": gbr_metrics}

    (ART_DIR / "yield_equations.json").write_text(json.dumps(equations, indent=2), encoding="utf-8")
    joblib.dump(gbr_models, ART_DIR / "yield_models.joblib")
    print(json.dumps(report, indent=2))
    return report


if __name__ == "__main__":
    train_all()
