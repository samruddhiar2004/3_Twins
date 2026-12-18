"""Train grouped-holdout early-warning disease risk classifiers (weather + spore cam)."""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, precision_recall_fscore_support, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA_PATH = ROOT / "ml" / "data" / "disease_benchmark.csv"
ART_DIR = ROOT / "ml" / "artifacts"

FEATURES = ["air_temp_c", "rh_pct", "vpd_kpa", "leaf_wet_hours", "spore_count_m3"]


def train() -> dict:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Missing {DATA_PATH}. Run ml/generate_benchmark_data.py first.")
    df = pd.read_csv(DATA_PATH)
    ART_DIR.mkdir(parents=True, exist_ok=True)
    artifacts = {}

    for (crop, system), sub in df.groupby(["crop", "system"]):
        key = f"{crop}_{system}"
        X = sub[FEATURES].values
        y = sub["disease_confirmed_72h"].values
        g = sub["group_id"].values

        tr, te = next(GroupShuffleSplit(n_splits=1, test_size=0.30, random_state=42).split(X, y, g))
        scaler = StandardScaler().fit(X[tr])
        clf = LogisticRegression(max_iter=1000).fit(scaler.transform(X[tr]), y[tr])
        prob = clf.predict_proba(scaler.transform(X[te]))[:, 1]
        pr, rc, f1, _ = precision_recall_fscore_support(y[te], prob >= 0.5, average="binary", zero_division=0)

        artifacts[key] = {
            "crop": crop,
            "system": system,
            "features": FEATURES,
            "mean": scaler.mean_.tolist(),
            "scale": scaler.scale_.tolist(),
            "coef": clf.coef_[0].tolist(),
            "intercept": float(clf.intercept_[0]),
            "metrics": {
                "auc": round(float(roc_auc_score(y[te], prob)), 4),
                "brier": round(float(brier_score_loss(y[te], prob)), 4),
                "precision": round(float(pr), 4),
                "recall": round(float(rc), 4),
                "f1": round(float(f1), 4),
                "test_n": int(len(te)),
            },
            "provenance": "literature_calibrated_benchmark",
        }

    (ART_DIR / "disease_models.json").write_text(json.dumps(artifacts, indent=2), encoding="utf-8")
    print(json.dumps({k: v["metrics"] for k, v in artifacts.items()}, indent=2))
    return artifacts


if __name__ == "__main__":
    train()
