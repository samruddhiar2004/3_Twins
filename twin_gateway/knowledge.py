"""SOP-grounded climate maintenance, fertigation A/B schedules, and farming technique metadata."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent


def _load_json(rel_path: str) -> dict[str, Any]:
    return json.loads((ROOT / rel_path).read_text(encoding="utf-8"))


def compute_climate_maintenance(
    amb_temp_c: float,
    amb_rh_pct: float,
    gh_temp_c: float,
    gh_rh_pct: float,
    gh_vpd_kpa: float,
    solar_w_m2: float,
) -> dict[str, Any]:
    """Derive review-only polyhouse climate hardware setpoints and visual animation drivers."""
    # Exhaust fans & cooling pad engage progressively above 26C / 28C / 32C
    if gh_temp_c >= 32.0:
        fan_duty_pct = 100
        cooling_pad_recommended = True
        tier = "HIGH_COOLING_REVIEW"
    elif gh_temp_c >= 28.0:
        fan_duty_pct = 75
        cooling_pad_recommended = True
        tier = "ACTIVE_VENTILATION_REVIEW"
    elif gh_temp_c >= 25.0:
        fan_duty_pct = 45
        cooling_pad_recommended = False
        tier = "MODERATE_VENTILATION"
    else:
        fan_duty_pct = 20
        cooling_pad_recommended = False
        tier = "CIRCULATION_ONLY"

    # Shade screen closes proportionally to solar radiation (>450 W/m2) or heat >=30C
    if gh_temp_c >= 30.0 or solar_w_m2 >= 650.0:
        shade_screen_pct = 85
    elif solar_w_m2 >= 350.0:
        shade_screen_pct = 50
    else:
        shade_screen_pct = 0

    condensation_risk = gh_rh_pct >= 85.0
    side_curtain_open_pct = 15 if condensation_risk and gh_temp_c < 20.0 else (80 if gh_temp_c >= 26.0 else 45)

    actions = []
    if gh_temp_c >= 30.0:
        actions.append("Inspect exhaust fans & evaporative cooling pad wetting; Gerbera/Tomato heat threshold exceeded.")
    if gh_vpd_kpa > 1.5:
        actions.append("VPD > 1.5 kPa: verify shade screen closure and check root-zone VWC before any misting.")
    if condensation_risk:
        actions.append("RH >= 85%: inspect airflow, HAF circulation fans, and morning ventilation to prevent Botrytis/Leaf Mould.")
    if not actions:
        actions.append("Polyhouse climate within provisional target band; routine monitoring only.")

    return {
        "status": "review_only",
        "approval_required": True,
        "tier": tier,
        "indoor_temp_c": round(gh_temp_c, 2),
        "outdoor_temp_c": round(amb_temp_c, 2),
        "delta_temp_c": round(gh_temp_c - amb_temp_c, 2),
        "indoor_rh_pct": round(gh_rh_pct, 2),
        "outdoor_rh_pct": round(amb_rh_pct, 2),
        "indoor_vpd_kpa": round(gh_vpd_kpa, 3),
        "solar_w_m2": round(solar_w_m2, 1),
        "hardware_drivers": {
            "exhaust_fan_duty_pct": fan_duty_pct,
            "haf_circulation_duty_pct": 100 if condensation_risk or gh_temp_c >= 26.0 else 50,
            "cooling_pad_active": cooling_pad_recommended,
            "shade_screen_pct": shade_screen_pct,
            "side_curtain_open_pct": side_curtain_open_pct,
        },
        "recommended_actions": actions,
    }


def build_fertigation_overview(dat: int = 75) -> dict[str, Any]:
    """Assemble week-by-week A/B tank and NPK reference budgets from config files."""
    ger_cfg = _load_json("Gerbera_Greenhouse/config/agronomy.json")
    ger_farm = next(iter(_load_json("Gerbera_Greenhouse/config/farms.json").values()))
    tom_gh_cfg = _load_json("Tomato_Greenhouse/config/agronomy.json")
    tom_of_cfg = _load_json("Tomato_Open_Field/config/agronomy.json")
    cap_gh_cfg = _load_json("capsicum_twin/config/greenhouse.json")
    cap_of_cfg = _load_json("capsicum_twin/config/open_field.json")

    week = max(1, (max(1, dat) - 1) // 7 + 1)
    scale = ger_farm["bed_area_m2"] / 500.0
    tank_a = [
        {
            "product": p["product"],
            "g_per_event": round(p["g_per_event_500m2"] * scale, 1),
            "kg_week": round(p["g_per_event_500m2"] * 3 * scale / 1000.0, 4),
        }
        for p in ger_cfg["fertigation_products"]
        if p["tank"] == "A"
    ]
    tank_b = [
        {
            "product": p["product"],
            "g_per_event": round(p["g_per_event_500m2"] * scale, 1),
            "kg_week": round(p["g_per_event_500m2"] * 3 * scale / 1000.0, 4),
        }
        for p in ger_cfg["fertigation_products"]
        if p["tank"] == "B"
    ]

    return {
        "status": "reference_only_not_prescription",
        "approval_required": True,
        "current_week": week,
        "dat": dat,
        "incompatibility_rule": "Separate concentrated Calcium Nitrate (Tank A) from Phosphates & Sulfates (Tank B); jar test & flush lines.",
        "schedule_pattern": "Tank A: Mon / Wed / Fri | Tank B: Tue / Thu / Sat | Sunday: Clear water / EC flush check",
        "gerbera_ab_tanks": {
            "bed_area_m2": ger_farm["bed_area_m2"],
            "tank_a_products": tank_a,
            "tank_b_products": tank_b,
            "target_feed_ec_ds_m": "1.5 - 2.0 (verify water EC)",
            "target_ph": "5.5 - 6.5",
        },
        "tomato_greenhouse_npk": {
            "cycle_days": tom_gh_cfg["reference_days"],
            "total_kg_ha": tom_gh_cfg["total_kg_ha"],
            "note": "Rawat et al. (2023) 300:150:150 kg/ha polyhouse reference; soil/tissue credits required.",
        },
        "tomato_open_field_npk": {
            "cycle_days": tom_of_cfg["reference_days"],
            "total_kg_ha": tom_of_cfg["total_kg_ha"],
            "basal_kg_ha": tom_of_cfg["basal_kg_ha"],
            "note": "TNAU drip hybrid 200:250:250 kg/ha reference; adjust P in high-P Maharashtra soils.",
        },
        "capsicum_budgets": {
            "greenhouse_kg_ha": cap_gh_cfg["nutrient_budget_kg_ha"],
            "open_field_kg_ha": cap_of_cfg["nutrient_budget_kg_ha"],
        },
    }


HOTSPOT_TECHNIQUES: dict[str, dict[str, Any]] = {
    "Bed_Tomato_GH": {
        "title": "Tomato Greenhouse Bay (Indeterminate Trellising)",
        "crop": "Tomato (Greenhouse)",
        "farming_techniques": [
            "Vertical string trellising on overhead GI wires at 20,000-28,000 plants/ha.",
            "Weekly side-shoot (sucker) pruning and lower senescent leaf removal for airflow.",
            "Pollen/fruit set review: avoid >32C during flowering; monitor concurrent trusses.",
            "Calibrated internal canopy sensors at plant height (never substitute outdoor AWS).",
        ],
        "scouting_sop": "Stratified >=15 plants/stratum & >=20 fruit; check Tuta absoluta mines, whitefly, Helicoverpa, Leaf Mould (RH>=85% for 8h).",
    },
    "Bed_Gerbera_GH": {
        "title": "Gerbera Cut-Flower Raised Beds (GER-GH-01)",
        "crop": "Gerbera jamesonii (Polyhouse)",
        "farming_techniques": [
            "Porous raised beds (~30 cm height), 30x30 or 40x30 cm spacing, 1 dripper per plant.",
            "Crown planted 1-2 cm ABOVE media surface to prevent Phytophthora crown rot.",
            "Target pH 5.5-6.5; planning water 0.5-0.7 L/plant/day (never outdoor ET0 x Kc).",
            "Harvest when 2-3 outer disc floret rows develop; sanitized tools & clean hydration.",
        ],
        "scouting_sop": "Sample >=20 stratified plants/zone weekly; check thrips (>=1/flower), spider mites (>=2/leaf), Botrytis (8+ wet hrs at 15-25C).",
    },
    "Bed_Capsicum_GH": {
        "title": "Capsicum Polyhouse Bay (Two-Stem Training)",
        "crop": "Capsicum annuum (Bell Pepper)",
        "farming_techniques": [
            "3 plants/m2 trained to 2 stems per plant on trellis twine (280-day scenario).",
            "Soil or cocopeat slab mode (15-30% target drain fraction in substrate, EC 1.8-2.5 dS/m).",
            "Maintain K/Ca balance during Fruit Fill (DAT 70-94) to avoid blossom-end rot.",
            "Keep feed pH 5.5-6.5 and measure drain EC/volume daily.",
        ],
        "scouting_sop": "Inspect growing tips & fruit for thrips, mites, fruit borer, anthracnose, powdery mildew.",
    },
    "Cooling_Pad_Wall": {
        "title": "Evaporative Cooling Pad & Ventilation System",
        "crop": "Polyhouse Climate Hardware",
        "farming_techniques": [
            "Cellulose pad wall on windward/west gable paired with east gable exhaust fans.",
            "Engages for review when indoor temperature approaches 28-32C; check pad algae/scale.",
            "Pair with overhead HAF circulation fans to eliminate stagnant humid pockets.",
        ],
        "scouting_sop": "Monitor Delta-T across pad and check condensation near pad inlet during cool mornings.",
    },
    "Shade_Screen_Mesh": {
        "title": "Retractable Shade Screen & UV Polyfilm",
        "crop": "Radiation & Thermal Buffer",
        "farming_techniques": [
            "50% aluminized/black shade net deploys during peak Maharashtra afternoon radiation.",
            "Reduces leaf temperature and VPD spikes without starving morning/evening PAR.",
            "Insect-proof 40-50 mesh side curtains & double-door airlock exclude whitefly/thrips.",
        ],
        "scouting_sop": "Inspect insect mesh tears weekly; check roof cleanliness and light transmission.",
    },
    "IoT_Room_Structure": {
        "title": "IoT Edge Room & Two-Tank Fertigation Skid",
        "crop": "Telemetry & A/B Dosing Control Room",
        "farming_techniques": [
            "Tank A (Calcium Nitrate, KNO3, Fe) kept strictly separate from Tank B (MAP, SOP, MgSO4, Micros).",
            "Venturi dosing manifold with inline EC/pH probes, disc filter, and zone solenoid valves.",
            "Edge IoT gateway aggregates 5-15 min sensor frames to hourly UTC/IST packets for Azure IoT Hub / Local SQLite.",
        ],
        "scouting_sop": "Verify EC/pH probe calibration weekly and reconcile Tank A/B mass balance against reference schedules.",
    },
    "AWS_Weather_Station": {
        "title": "External Shielded Automated Weather Station (AWS)",
        "crop": "Open-Field Meteorology Reference",
        "farming_techniques": [
            "Measures exterior ambient Air T/RH, 2m wind speed (anemometer), solar radiation (pyranometer), and rainfall.",
            "Drives FAO-56 Penman-Monteith ETo for Tomato Open-Field and Capsicum Open-Field.",
            "Never substituted directly for indoor polyhouse ET or internal canopy temperature.",
        ],
        "scouting_sop": "Clean rain gauge funnel & pyranometer dome weekly; audit 24h IST coverage >=90%.",
    },
    "Bed_Tomato_OF": {
        "title": "Tomato Open-Field Plot (Mulched Raised Beds)",
        "crop": "Tomato (Open Field)",
        "farming_techniques": [
            "15-25 cm raised beds with black plastic mulch, bamboo/wire stakes, and inline drip.",
            "FAO-56 ETc = ETo x Kc (0.60 -> 1.15 -> 0.80) minus effective rainfall; TAW/RAW soil balance.",
            "18,000-30,000 plants/ha; 150-day reference cycle.",
        ],
        "scouting_sop": "Published Helicoverpa ETL (8 eggs/15 plants or 1 larva/plant or 2% fruit damage); FAST DSV >= 15 early blight trigger.",
    },
    "Bed_Capsicum_OF": {
        "title": "Capsicum Open-Field Plot (Mulched Drip Beds)",
        "crop": "Capsicum annuum (Open Field)",
        "farming_techniques": [
            "3.7 plants/m2 on raised mulched beds with staking & wind protection (140-day cycle).",
            "Paired 15/30 cm VWC soil probes track depletion against calibrated FC/WP.",
            "Sentinel-2 10m/20m satellite indices (NDVI, NDMI, EVI, SAVI, VARI) monitor field spatial vigor.",
        ],
        "scouting_sop": "Check fruit borer, thrips, mites, sunscald, and wet-canopy fungal risk after rain.",
    },
}
