"""Crop- and growth-stage-aware fertigation planner and A/B tank mass-balance solver."""
from __future__ import annotations

from typing import Any

import numpy as np
from scipy.optimize import lsq_linear

from .config_loader import load_crop_config, load_fertilizers
from .engine import resolve_stage


def _weekly_target_npk(cfg: dict[str, Any], dat: int) -> tuple[dict[str, float], str]:
    """Compute reference weekly N, P2O5, K2O (kg/ha/week) from SOP schedules."""
    nut = cfg["nutrition"]
    if cfg["crop"] == "gerbera" and cfg["system"] == "greenhouse":
        week = dat // 7 + 1
        if week < 3:
            return {"N": 0.0, "P2O5": 0.0, "K2O": 0.0}, "Establishment weeks 1-2: starter soil-test plan only"
        # Convert 500 m2 reference (0.05 ha) -> per ha (*20)
        wk = nut["weekly_kg_500m2"]
        return {"N": wk["N"] * 20.0, "P2O5": wk["P2O5"] * 20.0, "K2O": wk["K2O"] * 20.0}, "TNAU two-tank polyhouse schedule (Mon/Wed/Fri A, Tue/Thu/Sat B)"

    segments = nut.get("segments")
    if segments:
        week = max(1, (max(1, dat) - 1) // 7 + 1)
        start_d, end_d = 7 * (week - 1) + 1, 7 * week
        vals = [0.0, 0.0, 0.0]
        for seg in segments:
            overlap = max(0, min(end_d, seg["end"]) - max(start_d, seg["start"]) + 1)
            if overlap > 0:
                span = max(1, seg["end"] - seg["start"] + 1)
                for i in range(3):
                    vals[i] += overlap * seg["kg_ha"][i] / span
        if sum(vals) > 0:
            return {"N": round(vals[0], 3), "P2O5": round(vals[1], 3), "K2O": round(vals[2], 3)}, nut["source"]

    # Fallback stage-fraction allocation over cycle weeks
    stage = resolve_stage(cfg, dat)
    stage_weeks = max(1.0, (stage["dat_end"] - stage["dat_start"] + 1) / 7.0)
    tot = nut.get("total_kg_ha") or nut.get("total_kg_ha_annual")
    return {
        "N": round(tot["N"] * stage["n_frac"] / stage_weeks, 3),
        "P2O5": round(tot["P2O5"] * stage["p_frac"] / stage_weeks, 3),
        "K2O": round(tot["K2O"] * stage["k_frac"] / stage_weeks, 3),
    }, nut["source"]


def solve_fertigation_plan(
    crop: str,
    system: str,
    dat: int,
    area_m2: float = 1000.0,
    events_per_week: int = 3,
    soil_n_credit_kg_ha: float = 0.0,
    soil_p_credit_kg_ha: float = 0.0,
    soil_k_credit_kg_ha: float = 0.0,
    water_ec_ds_m: float = 0.4,
    irrigation_l_week: float | None = None,
) -> dict[str, Any]:
    """Solve non-negative fertilizer product weights split into incompatible Tank A & Tank B."""
    cfg = load_crop_config(crop, system)
    ferts = load_fertilizers()
    stage = resolve_stage(cfg, dat)
    area_ha = area_m2 / 10000.0
    week = dat // 7 + 1

    # Gerbera greenhouse uses exact TNAU two-tank recipe directly scaled by net bed area / 500 m2
    if crop == "gerbera" and system == "greenhouse":
        active = week >= 3 and week <= 104
        scale = area_m2 / 500.0
        tank_a, tank_b = [], []
        n_tot = p_tot = k_tot = ca_tot = mg_tot = 0.0
        for item in cfg["nutrition"]["ab_tank_500m2_g_per_event"]:
            g_event = round(item["g_per_event"] * scale, 1) if active else 0.0
            kg_week = round(g_event * 3.0 / 1000.0, 4)
            row = {"tank": item["tank"], "product": item["product"], "g_per_event": g_event, "kg_per_week": kg_week}
            (tank_a if item["tank"] == "A" else tank_b).append(row)
            n_tot += kg_week * item.get("n_pct", 0.0) / 100.0
            p_tot += kg_week * item.get("p2o5_pct", 0.0) / 100.0
            k_tot += kg_week * item.get("k2o_pct", 0.0) / 100.0
            ca_tot += kg_week * item.get("ca_pct", 0.0) / 100.0
            mg_tot += kg_week * item.get("mg_pct", 0.0) / 100.0

        return {
            "crop": crop,
            "system": system,
            "dat": dat,
            "week": week,
            "stage": stage["id"],
            "area_m2": area_m2,
            "events_per_week": 3,
            "schedule": "Tank A Mon/Wed/Fri; Tank B Tue/Thu/Sat (never mix Calcium Nitrate with phosphates/sulfates)",
            "target_npk_kg_field_week": {"N": round(n_tot, 4), "P2O5": round(p_tot, 4), "K2O": round(k_tot, 4)},
            "secondary_kg_field_week": {"Ca": round(ca_tot, 4), "Mg": round(mg_tot, 4)},
            "tank_a": tank_a,
            "tank_b": tank_b,
            "micronutrients": [x for x in tank_b if x["product"] in ("Manganese sulphate", "Zinc sulphate", "Copper sulphate", "Sodium molybdate", "Borax")] + [x for x in tank_a if "Fe" in x["product"]],
            "estimated_feed_ec_ds_m": round(water_ec_ds_m + 1.15, 2),
            "target_ph_range": cfg["soil_requirements"]["ph_opt"],
            "source": cfg["nutrition"]["source"],
            "approval_required": True,
        }

    # For Tomato & Capsicum (GH & OF), solve non-negative mass balance across water-soluble products
    ref_npk_ha, source = _weekly_target_npk(cfg, dat)
    cycle_weeks = max(1.0, cfg["cycle_days"] / 7.0)
    # Prorate soil credit gently over cycle
    net_n_ha = max(0.0, ref_npk_ha["N"] - soil_n_credit_kg_ha / cycle_weeks)
    net_p_ha = max(0.0, ref_npk_ha["P2O5"] - soil_p_credit_kg_ha / cycle_weeks)
    net_k_ha = max(0.0, ref_npk_ha["K2O"] - soil_k_credit_kg_ha / cycle_weeks)

    target_field = np.array([
        net_n_ha * area_ha,
        net_p_ha * area_ha,
        net_k_ha * area_ha,
        # Secondary Ca & Mg proportional targets (~40% of N for Ca, ~15% of N for Mg)
        0.40 * net_n_ha * area_ha,
        0.15 * net_n_ha * area_ha,
    ])

    products = ferts["products"]
    # Matrix A (5 nutrients x M products), nutrient fractions in decimal
    A = np.array([
        [p["n_pct"] / 100.0 for p in products],
        [p["p2o5_pct"] / 100.0 for p in products],
        [p["k2o_pct"] / 100.0 for p in products],
        [p["ca_pct"] / 100.0 for p in products],
        [p["mg_pct"] / 100.0 for p in products],
    ])
    # Slight weights so N, P, K are matched tightly while Ca/Mg are balanced cleanly
    W = np.diag([1.4, 1.4, 1.4, 0.8, 0.8])
    res = lsq_linear(W @ A, W @ target_field, bounds=(0.0, np.inf))
    masses_kg_week = np.round(res.x, 4)

    tank_a, tank_b = [], []
    ec_salt_load = 0.0
    for p, m in zip(products, masses_kg_week):
        if m <= 1e-4:
            continue
        row = {
            "tank": p["tank"],
            "product": p["name"],
            "kg_per_week": float(round(m, 3)),
            "g_per_event": float(round(m * 1000.0 / max(1, events_per_week), 1)),
        }
        (tank_a if p["tank"] == "A" else tank_b).append(row)
        ec_salt_load += m * p["ec_per_g_l"]

    micros = []
    for mic in ferts["micronutrient_mix"]:
        # Scaled by area and stage demand
        g_wk = round(mic["target_ppm"] * 12.0 * (area_m2 / 500.0) / (mic["pct"] / 100.0), 1)
        micros.append({"tank": mic["tank"], "product": mic["name"], "element": mic["element"], "g_per_week": g_wk})

    delivered = A @ masses_kg_week
    water_l = irrigation_l_week or (area_m2 * 18.0)  # default ~2.5 L/m2/day
    est_ec = round(water_ec_ds_m + (ec_salt_load * 1000.0) / max(100.0, water_l), 2)

    return {
        "crop": crop,
        "system": system,
        "dat": dat,
        "week": week,
        "stage": stage["id"],
        "area_m2": area_m2,
        "events_per_week": events_per_week,
        "schedule": "Separate concentrated Tank A (Ca + KNO3 + Fe-EDTA) from Tank B (Phosphates + Sulfates + Mg + Micros); inject sequentially with flush.",
        "target_npk_kg_field_week": {"N": round(float(target_field[0]), 3), "P2O5": round(float(target_field[1]), 3), "K2O": round(float(target_field[2]), 3)},
        "solved_delivered_kg_field_week": {
            "N": round(float(delivered[0]), 3),
            "P2O5": round(float(delivered[1]), 3),
            "K2O": round(float(delivered[2]), 3),
            "Ca": round(float(delivered[3]), 3),
            "Mg": round(float(delivered[4]), 3),
        },
        "tank_a": tank_a,
        "tank_b": tank_b,
        "micronutrients": micros,
        "estimated_feed_ec_ds_m": est_ec,
        "target_ec_range": cfg["soil_requirements"]["ec_opt_ds_m"],
        "target_ph_range": cfg["soil_requirements"]["ph_opt"],
        "source": source,
        "approval_required": True,
    }
