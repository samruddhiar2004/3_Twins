"""Generate literature-calibrated farm-season benchmark datasets for yield & disease modeling.

Note: Data generated here represents agronomic response curves derived from ICAR, TNAU,
Rawat et al. (2023), and FAO-56 parameters for pre-deployment prototyping and testing.
It is explicitly tagged `data_provenance='literature_calibrated_benchmark'` and must be
replaced by real multi-farm trial data before commercial agronomic release.
"""
from __future__ import annotations

import json
from pathlib import Path
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "ml" / "data"


def _clip_gauss(rng: np.random.Generator, x: np.ndarray, opt: float, width: float) -> np.ndarray:
    return np.exp(-0.5 * ((x - opt) / width) ** 2)


def generate_yield_dataset(n_farms: int = 80, seasons_per_farm: int = 4, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    for path in sorted((ROOT / "config" / "crops").glob("*.json")):
        cfg = json.loads(path.read_text(encoding="utf-8"))
        crop, system = cfg["crop"], cfg["system"]
        clim = cfg["climate"]
        sreq = cfg["soil_requirements"]
        bench = cfg["yield_benchmark"]

        t_opt = float(np.mean(clim["day_temp_opt_c"]))
        vpd_opt = float(np.mean(clim["vpd_opt_kpa"]))
        dli_opt = float(np.mean(clim["dli_opt_mol_m2"]))
        ph_opt = float(np.mean(sreq["ph_opt"]))
        ec_opt = float(np.mean(sreq["ec_opt_ds_m"]))
        co2_opt = float(np.mean(clim["co2_opt_ppm"]))

        base_y = bench["optimal_stems_m2_yr"] if crop == "gerbera" else bench["optimal_t_ha"]
        unit = bench["unit"]

        for farm_idx in range(n_farms):
            for season_idx in range(seasons_per_farm):
                group_id = f"{crop[:3]}_{system[:2]}_F{farm_idx:02d}_S{season_idx}"
                mean_temp = rng.uniform(t_opt - 5.5, t_opt + 6.5)
                mean_rh = rng.uniform(48.0, 90.0)
                es = 0.6108 * np.exp(17.27 * mean_temp / (mean_temp + 237.3))
                mean_vpd = max(0.2, es * (1.0 - mean_rh / 100.0))
                dli = rng.uniform(dli_opt * 0.65, dli_opt * 1.25)
                co2 = rng.uniform(390, 950) if system == "greenhouse" else rng.uniform(395, 430)
                soil_ph = rng.uniform(sreq["ph_opt"][0] - 0.8, sreq["ph_opt"][1] + 0.9)
                root_ec = rng.uniform(0.7, sreq["ec_max_ds_m"] + 0.4)
                water_ks = rng.uniform(0.62, 1.0)
                npk_adequacy = rng.uniform(0.65, 1.15)
                disease_pressure = rng.uniform(0.0, 0.35)

                # Mechanistic multiplicative + quadratic stress response (Liebig/Mitscherlich-inspired)
                f_temp = _clip_gauss(rng, np.array([mean_temp]), t_opt, 4.8)[0]
                f_vpd = _clip_gauss(rng, np.array([mean_vpd]), vpd_opt, 0.55)[0]
                f_dli = min(1.06, 0.55 + 0.50 * (dli / dli_opt))
                f_ph = _clip_gauss(rng, np.array([soil_ph]), ph_opt, 1.05)[0]
                f_ec = 1.0 if root_ec <= sreq["ec_opt_ds_m"][1] else max(0.55, 1.0 - 0.25 * (root_ec - sreq["ec_opt_ds_m"][1]))
                f_npk = min(1.05, 0.5 + 0.52 * npk_adequacy - 0.12 * max(0.0, npk_adequacy - 1.05) ** 2)
                f_co2 = 1.0 + (0.08 * min(1.0, max(0.0, (co2 - 400.0) / 400.0)) if system == "greenhouse" else 0.0)

                yield_val = (
                    base_y
                    * (0.35 + 0.65 * f_temp * f_vpd)
                    * f_dli
                    * f_ph
                    * f_ec
                    * water_ks
                    * f_npk
                    * f_co2
                    * (1.0 - 0.65 * disease_pressure)
                    + rng.normal(0.0, base_y * 0.03)
                )
                yield_val = max(base_y * 0.20, float(yield_val))

                marketable_pct = float(
                    np.clip(
                        bench["marketable_fraction_ref"] * 100.0
                        * (1.0 - 0.45 * disease_pressure)
                        * (0.9 + 0.1 * water_ks)
                        + rng.normal(0.0, 2.0),
                        45.0,
                        97.0,
                    )
                )
                rows.append(
                    {
                        "crop": crop,
                        "system": system,
                        "group_id": group_id,
                        "mean_day_temp_c": round(float(mean_temp), 2),
                        "mean_rh_pct": round(float(mean_rh), 2),
                        "mean_vpd_kpa": round(float(mean_vpd), 3),
                        "dli_mol_m2": round(float(dli), 2),
                        "co2_ppm": round(float(co2), 1),
                        "soil_ph": round(float(soil_ph), 2),
                        "root_ec_ds_m": round(float(root_ec), 2),
                        "water_stress_ks": round(float(water_ks), 3),
                        "npk_adequacy_ratio": round(float(npk_adequacy), 3),
                        "disease_pressure_idx": round(float(disease_pressure), 3),
                        "yield_value": round(yield_val, 2),
                        "yield_unit": unit,
                        "marketable_pct": round(marketable_pct, 1),
                        "data_provenance": "literature_calibrated_benchmark",
                    }
                )
    return pd.DataFrame(rows)


def generate_disease_dataset(n_samples: int = 1800, seed: int = 77) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    rows = []
    crops = ["tomato", "capsicum", "gerbera"]
    systems = ["greenhouse", "open_field"]
    for i in range(n_samples):
        crop = crops[i % 3]
        system = systems[(i // 3) % 2]
        group_id = f"{crop}_{system}_G{i % 15:02d}"
        temp = rng.uniform(12.0, 36.0)
        rh = rng.uniform(45.0, 98.0)
        es = 0.6108 * np.exp(17.27 * temp / (temp + 237.3))
        vpd = max(0.05, es * (1.0 - rh / 100.0))
        leaf_wet_h = rng.uniform(0.0, 18.0) if rh > 75 else rng.uniform(0.0, 4.0)
        spore_load = rng.uniform(20.0, 900.0) if (rh >= 80 and leaf_wet_h >= 5) else rng.uniform(5.0, 260.0)

        # Log-odds risk aligned with SOP pathogen thresholds
        logit = -4.2 + 0.055 * (rh - 75.0) + 0.24 * (leaf_wet_h - 6.0) + 0.0035 * (spore_load - 250.0) - 0.9 * (vpd - 0.6)
        if 16.0 <= temp <= 26.0:
            logit += 1.1
        prob = 1.0 / (1.0 + np.exp(-logit))
        label = int(rng.random() < prob)

        rows.append(
            {
                "crop": crop,
                "system": system,
                "group_id": group_id,
                "air_temp_c": round(float(temp), 2),
                "rh_pct": round(float(rh), 2),
                "vpd_kpa": round(float(vpd), 3),
                "leaf_wet_hours": round(float(leaf_wet_h), 2),
                "spore_count_m3": round(float(spore_load), 1),
                "disease_confirmed_72h": label,
                "data_provenance": "literature_calibrated_benchmark",
            }
        )
    return pd.DataFrame(rows)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    df_y = generate_yield_dataset()
    df_d = generate_disease_dataset()
    df_y.to_csv(OUT_DIR / "yield_benchmark.csv", index=False)
    df_d.to_csv(OUT_DIR / "disease_benchmark.csv", index=False)
    print(f"Saved yield_benchmark.csv ({len(df_y)} rows) and disease_benchmark.csv ({len(df_d)} rows)")


if __name__ == "__main__":
    main()
