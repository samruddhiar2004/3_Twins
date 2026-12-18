"""Unified multi-crop agronomic rule engine (Tomato, Capsicum, Gerbera × Greenhouse/Open-Field)."""
from __future__ import annotations

import math
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from .config_loader import load_crop_config, load_farms
from .contract import Telemetry

TZ = ZoneInfo("Asia/Kolkata")


def calc_vpd(temp_c: float, rh_pct: float) -> float:
    es = 0.6108 * math.exp(17.27 * temp_c / (temp_c + 237.3))
    return max(0.0, es * (1.0 - rh_pct / 100.0))


def calc_leaf_vpd(leaf_temp_c: float, air_temp_c: float, rh_pct: float) -> float:
    es_leaf = 0.6108 * math.exp(17.27 * leaf_temp_c / (leaf_temp_c + 237.3))
    ea_air = 0.6108 * math.exp(17.27 * air_temp_c / (air_temp_c + 237.3)) * (rh_pct / 100.0)
    return round(es_leaf - ea_air, 3)


def resolve_stage(cfg: dict[str, Any], dat: int) -> dict[str, Any]:
    stages = cfg["stages"]
    for st in stages:
        if st["dat_start"] <= dat <= st["dat_end"]:
            return st
    return stages[-1]


def fast_dsv_day(d: dict[str, Any]) -> int | None:
    """UC IPM FAST Daily Severity Value for early blight."""
    h = d.get("leaf_wet_hours")
    t = d.get("wet_mean_temp_c")
    if h == 0:
        return 0
    if h is None or t is None:
        return None
    tr = math.floor(t + 0.5)
    if 13 <= tr <= 17:
        limits = [6, 15, 20, 24]
    elif 18 <= tr <= 20 or 26 <= tr <= 29:
        limits = [3, 8, 15, 22]
    elif 21 <= tr <= 25:
        limits = [2, 5, 12, 20]
    else:
        return None
    return sum(h >= x + 1 for x in limits)


def _compute_irrigation(
    e: Telemetry,
    cfg: dict[str, Any],
    farm: dict[str, Any],
    stage_obj: dict[str, Any],
    prev: dict[str, Any] | None,
    dat: int,
    soil_vwc: float | None,
    alerts: list[dict[str, Any]],
    quality: list[str],
) -> dict[str, Any]:
    area_m2 = farm["area_m2"]
    area_ha = farm.get("area_ha", area_m2 / 10000.0)
    eff = farm.get("efficiency", 0.88)
    p_dep = cfg["soil_requirements"]["depletion_fraction_p"]
    fc = farm.get("fc")
    pwp = farm.get("pwp")
    sat = farm.get("saturation_vwc")
    root_depth = stage_obj["root_depth_m"]

    taw_mm = raw_mm = dr_mm = ks = None
    if soil_vwc is not None and farm.get("soil_calibrated") and fc is not None and pwp is not None:
        if not 0 <= pwp < fc < (sat or 0.9) <= 0.9:
            raise ValueError("Invalid soil calibration bounds in farm registry")
        taw_mm = round(1000.0 * (fc - pwp) * root_depth, 2)
        raw_mm = round(p_dep * taw_mm, 2)
        dr_mm = round(max(0.0, min(taw_mm, 1000.0 * (fc - soil_vwc) * root_depth)), 2)
        ks = 1.0 if dr_mm <= raw_mm else round((taw_mm - dr_mm) / max(1e-6, taw_mm - raw_mm), 3)

        if soil_vwc <= fc - p_dep * (fc - pwp):
            alerts.append(
                {
                    "code": "SOIL_DEPLETION",
                    "level": "high",
                    "kind": "operational_alert",
                    "action": f"Root-zone VWC ({soil_vwc:.3f}) reached depletion trigger; schedule review-approved irrigation.",
                }
            )
        if sat is not None and soil_vwc >= sat:
            alerts.append(
                {
                    "code": "SOIL_SATURATION",
                    "level": "high",
                    "kind": "operational_alert",
                    "action": "Root-zone near saturation; withhold irrigation and inspect drainage / root rot.",
                }
            )
    else:
        quality.append("Soil calibration or root-zone VWC incomplete")

    irrigation: dict[str, Any] = {
        "method": "FAO56_ETo_Kc" if e.system == "open_field" else ("cocopeat_drain" if e.media == "cocopeat" else "gh_microclimate_regression"),
        "status": "review_only",
        "kc": stage_obj["kc"],
        "taw_mm": taw_mm,
        "raw_mm": raw_mm,
        "depletion_mm": dr_mm,
        "water_stress_ks": ks,
        "gross_l_reference": None,
        "liters_per_plant": None,
    }

    blocked = any(a["code"] in ("SOIL_SATURATION", "CROWN_WET") for a in alerts)
    if e.system == "open_field":
        if prev and prev.get("eto_mm") is not None:
            etc_mm = stage_obj["kc"] * prev["eto_mm"]
            eff_rain = prev.get("effective_rain_mm") or 0.0
            net_mm = max(0.0, etc_mm - eff_rain)
            gross_l = 0.0 if blocked else round(net_mm * area_ha * 10000.0 / eff, 1)
            irrigation.update(
                etc_mm=round(etc_mm, 3),
                effective_rain_mm=round(eff_rain, 2),
                net_mm=round(net_mm, 2),
                gross_l_reference=gross_l,
                liters_per_plant=round(gross_l / max(1, farm["plant_count"]), 3),
                basis_day=prev["day"],
            )
        else:
            quality.append("Previous-day ETo unavailable for FAO-56 water reference")
    elif e.media == "cocopeat":
        rad = prev.get("radiation_mj_m2") if prev else None
        if rad is not None:
            # Standard radiation-driven substrate transpiration estimate (~0.26 L/MJ/m2 scaled by Kc)
            water_loss_l_m2 = max(0.4, 0.24 * rad * stage_obj["kc"])
            target_drain = e.drain_fraction if e.drain_fraction is not None else 0.20
            gross_l_m2 = water_loss_l_m2 / max(0.5, 1.0 - min(0.4, target_drain))
            gross_l = 0.0 if blocked else round(gross_l_m2 * area_m2, 1)
            irrigation.update(
                target_drain_fraction=target_drain,
                gross_l_reference=gross_l,
                liters_per_plant=round(gross_l / max(1, farm["plant_count"]), 3),
                basis_day=prev["day"],
            )
        else:
            quality.append("Previous-day radiation unavailable for substrate drain model")
    else:
        m = farm.get("gh_water_model")
        if prev and prev.get("radiation_mj_m2") is not None and prev.get("mean_day_vpd_kpa") is not None and m and m.get("approved"):
            per_plant = max(0.0, m["intercept"] + m["radiation_coef"] * prev["radiation_mj_m2"] + m["vpd_coef"] * prev["mean_day_vpd_kpa"])
            per_plant = min(per_plant, m["max_l_plant_day"])
            gross_l = 0.0 if blocked else round(per_plant * farm["plant_count"], 1)
            irrigation.update(
                gross_l_reference=gross_l,
                liters_per_plant=round(per_plant, 3),
                basis_day=prev["day"],
            )
        else:
            quality.append("Greenhouse water regression inputs missing or unapproved")

    return irrigation


def evaluate(e: Telemetry, old: dict[str, Any] | None = None, now: datetime | None = None) -> tuple[dict[str, Any], bool]:
    """Evaluate incoming telemetry into an updated digital twin state."""
    now = now or datetime.now(timezone.utc)
    farms = load_farms()
    farm = farms.get(e.field_id)
    if not farm or e.device_id not in farm["devices"]:
        raise ValueError(f"Unknown device/field pair: {e.device_id} @ {e.field_id}")
    if farm["crop"] != e.crop or farm["system"] != e.system:
        raise ValueError(f"Telemetry crop/system ({e.crop}/{e.system}) mismatches farm registry")
    if e.timestamp > now + timedelta(minutes=5):
        raise ValueError("Future telemetry timestamp rejected")

    cfg = load_crop_config(e.crop, e.system)
    local_day = e.timestamp.astimezone(TZ).date()
    planted = date.fromisoformat(farm["transplant_date"])
    dat = (local_day - planted).days
    if dat < 0:
        raise ValueError("Pre-transplant event rejected")

    if old and e.timestamp <= datetime.fromisoformat(old["timestamp"]):
        return old, False

    days: dict[str, Any] = dict((old or {}).get("daily_history", {}))
    alerts: list[dict[str, Any]] = []
    quality: list[str] = []

    def add_alert(code: str, level: str, action: str, kind: str = "operational_alert") -> None:
        alerts.append({"code": code, "level": level, "kind": kind, "action": action})

    if e.daily:
        d = e.daily
        if not planted <= d.day < local_day:
            raise ValueError("Daily summary must be completed local day after transplant")
        if d.coverage_pct >= 90:
            days[str(d.day)] = d.model_dump(mode="json")
        else:
            quality.append("Daily coverage below 90%; summary excluded from GDD/DSV")

    prev = days.get(str(local_day - timedelta(days=1)))
    stage_obj = resolve_stage(cfg, dat)
    current_stage = e.observed_stage or stage_obj["id"]

    # GDD calculation
    base_t = cfg.get("base_temp_c")
    cap_t = cfg.get("upper_gdd_temp_c") or 35.0
    if base_t is None:
        gdd = None
        quality.append("Gerbera thermal base temperature unvalidated; GDD disabled; using observed/DAT stage")
    else:
        gdd = round(
            sum(
                max(0.0, (min(d["tmin_c"], cap_t) + min(d["tmax_c"], cap_t)) / 2.0 - base_t)
                for k, d in days.items()
                if k < str(local_day)
            ),
            2,
        )
        if len(days) < dat:
            quality.append(f"GDD partial ({len(days)}/{dat} completed days recorded)")

    # Climate & VPD checks
    vp = round(calc_vpd(e.air_temp_c, e.rh_pct), 3)
    leaf_vpd = None if e.leaf_temp_c is None else calc_leaf_vpd(e.leaf_temp_c, e.air_temp_c, e.rh_pct)
    clim = cfg["climate"]

    if e.air_temp_c >= clim["temp_abs_max_c"] or e.air_temp_c < clim["temp_abs_min_c"]:
        add_alert("TEMP_EXTREME", "high", f"Air temp {e.air_temp_c:.1f}°C outside tolerance [{clim['temp_abs_min_c']}, {clim['temp_abs_max_c']}]°C; check shade/ventilation/heating.")
    elif e.air_temp_c >= clim["heat_repro_c"]:
        add_alert("HEAT_REPRO", "high", f"Air temp {e.air_temp_c:.1f}°C risks flower/pollen abortion; inspect shading, ventilation, and misting.")

    if vp > clim["vpd_max_kpa"]:
        add_alert("VPD_HIGH", "review", f"VPD {vp:.2f} kPa > {clim['vpd_max_kpa']} kPa; check root moisture & scout thrips/mites.")
    elif vp < clim["vpd_min_kpa"]:
        add_alert("VPD_LOW", "review", f"VPD {vp:.2f} kPa < {clim['vpd_min_kpa']} kPa; inspect airflow & condensation risk.")

    if e.rh_pct >= clim["rh_condensation_pct"] or (leaf_vpd is not None and leaf_vpd <= 0):
        add_alert("CONDENSATION_RISK", "review", f"RH {e.rh_pct:.0f}% or leaf dew point reached; ventilate and inspect foliage/flowers.")

    if e.system == "greenhouse" and e.co2_ppm is not None and e.co2_ppm < clim["co2_opt_ppm"][0]:
        if (e.par_umol_m2_s or 0) > 250:
            add_alert("CO2_DEPLETION", "info", f"Canopy CO2 {e.co2_ppm:.0f} ppm below daytime target {clim['co2_opt_ppm'][0]} ppm; review ventilation/enrichment.")

    if e.crown_wet and e.crop == "gerbera":
        add_alert("CROWN_WET", "high", "Gerbera crown wetness detected; keep crown 1-2 cm above dry surface and inspect Phytophthora.")

    # Soil moisture, pH, EC
    soil_vwc = None
    if e.soil_vwc_15 is not None and e.soil_vwc_30 is not None:
        soil_vwc = round((e.soil_vwc_15 + e.soil_vwc_30) / 2.0, 4)
    elif e.soil_vwc_15 is not None:
        soil_vwc = e.soil_vwc_15

    soil_req = cfg["soil_requirements"]
    if e.root_ph is not None and not (soil_req["ph_opt"][0] <= e.root_ph <= soil_req["ph_opt"][1]):
        add_alert("ROOT_PH", "review", f"Root-zone pH {e.root_ph:.2f} outside target {soil_req['ph_opt']}; verify calibration and nutrient solubility.")
    if e.root_ec_ds_m is not None and e.root_ec_ds_m >= soil_req["ec_max_ds_m"]:
        add_alert("EC_HIGH", "high", f"Root EC {e.root_ec_ds_m:.2f} dS/m >= {soil_req['ec_max_ds_m']} dS/m; review feed EC and leaching fraction.")

    irrigation = _compute_irrigation(e, cfg, farm, stage_obj, prev, dat, soil_vwc, alerts, quality)

    # Disease weather screens
    dsv_values = [fast_dsv_day(days[str(local_day - timedelta(days=i))]) if str(local_day - timedelta(days=i)) in days else None for i in range(1, 8)]
    rolling_dsv = sum(x for x in dsv_values if x is not None)
    if e.crop == "tomato" and rolling_dsv >= 15:
        add_alert("EARLY_BLIGHT_DSV", "high", f"7-day FAST DSV={rolling_dsv} (>=15); urgent early blight scouting.")
    if e.crop == "tomato" and prev and (prev.get("late_blight_consecutive_hours") or 0) >= 10:
        add_alert("LATE_BLIGHT_WEATHER", "high", "Prolonged cool/wet hours >=10h; inspect urgently for late blight.")
    if e.crop == "gerbera" and prev and (prev.get("botrytis_conducive_hours") or 0) >= 8:
        add_alert("BOTRYTIS_WEATHER", "high", "Conducive wet petals >=8h (15-25°C, RH>=85%); ventilate and inspect grey mould.")
    if e.system == "greenhouse" and prev and (prev.get("rh85_hours") or 0) >= 8:
        add_alert("HUMID_NIGHT", "review", "RH>=85% for >=8h overnight; check lower-canopy leaf mould & airflow.")

    # Scouting thresholds
    scout = e.scouting.model_dump(mode="json") if e.scouting else (old or {}).get("last_scout")
    if scout and e.timestamp - datetime.fromisoformat(scout["observed_at"]) <= timedelta(hours=72):
        n = scout["plants"]
        if e.crop == "tomato" and n >= 15:
            eggs, larv = scout.get("fruit_borer_eggs"), scout.get("fruit_borer_larvae")
            fe, fd = scout.get("fruits_examined"), scout.get("fruits_borer_damaged")
            if (eggs is not None and eggs / n >= 8 / 15) or (larv is not None and larv >= 1) or (fe and fe >= 20 and fd is not None and fd / fe >= 0.02):
                add_alert("FRUIT_BORER_ETL", "high", "Helicoverpa ETL reached; agronomist IPM review required.", "published_etl")
        for key, limit, code in [("thrips_per_flower", 1 if e.crop == "gerbera" else 2, "THRIPS"), ("mites_per_leaf", 2, "MITES"), ("whitefly_per_leaf", 1 if e.crop == "tomato" else 2, "WHITEFLY"), ("active_mines", 1, "LEAF_MINER")]:
            if scout.get(key) is not None and scout[key] >= limit:
                add_alert(code, "review", f"Scouting count {key}={scout[key]} reached trigger ({limit}); verify species and natural enemies.")
        for sym in scout.get("symptoms", []):
            add_alert("SYM_" + sym.upper(), "high", f"Observed symptom '{sym.replace('_', ' ')}'; isolate if infectious and verify lab diagnosis.", "diagnostic_alert")
    else:
        quality.append("Scouting missing or >72h old")

    # Spore-cam telemetry snapshot
    spore_data = e.spore_cam.model_dump(mode="json") if e.spore_cam else (old or {}).get("last_spore_cam")
    if spore_data:
        if spore_data["spore_count_m3"] >= 450:
            add_alert("SPORE_CAM_SPIKE", "high", f"Spore Cam ({spore_data['camera_id']}) detected {spore_data['spore_count_m3']:.0f} spores/m³ ({spore_data['dominant_spore_class']}); inspect hotspot immediately.", "vision_early_warning")
        if spore_data["foliar_lesion_pct"] >= 3.0:
            add_alert("SPORE_CAM_LESION", "high", f"Spore Cam detected {spore_data['foliar_lesion_pct']:.1f}% foliar lesion area; review preventive & corrective IPM.", "vision_diagnosis")

    if now - e.timestamp > timedelta(hours=2):
        quality.append("Stale telemetry >2h; verify sensor gateway")

    marketable_pct = round(100.0 * e.harvest_marketable / e.harvest_total, 1) if e.harvest_total and e.harvest_marketable is not None else None
    spatial_nodes = [n.model_dump(mode="json") for n in e.spatial_nodes] if e.spatial_nodes else (old or {}).get("spatial_nodes", [])

    state: dict[str, Any] = {
        "field_id": e.field_id,
        "farm_name": farm["name"],
        "crop": e.crop,
        "system": e.system,
        "media": e.media,
        "cultivar": farm["cultivar"],
        "flower_color": farm.get("flower_color"),
        "timestamp": e.timestamp.isoformat(),
        "event_id": e.event_id,
        "dat": dat,
        "cycle_days": cfg["cycle_days"],
        "gdd": gdd,
        "gdd_complete": base_t is not None and len(days) >= dat,
        "stage": current_stage,
        "stage_source": "observed" if e.observed_stage else "DAT_schedule",
        "air_temp_c": e.air_temp_c,
        "rh_pct": e.rh_pct,
        "vpd_kpa": vp,
        "leaf_vpd_kpa": leaf_vpd,
        "par_umol_m2_s": e.par_umol_m2_s,
        "co2_ppm": e.co2_ppm,
        "solar_radiation_w_m2": e.solar_radiation_w_m2,
        "wind_speed_m_s": e.wind_speed_m_s,
        "rain_mm_hr": e.rain_mm_hr,
        "soil_vwc": soil_vwc,
        "soil_vwc_15": e.soil_vwc_15,
        "soil_vwc_30": e.soil_vwc_30,
        "soil_temp_c": e.soil_temp_c,
        "root_ec_ds_m": e.root_ec_ds_m,
        "root_ph": e.root_ph,
        "feed_ec_ds_m": e.feed_ec_ds_m,
        "feed_ph": e.feed_ph,
        "crown_wet": e.crown_wet,
        "leaf_wet": e.leaf_wet,
        "biometrics": {
            "canopy_height_cm": e.canopy_height_cm,
            "fruit_load_per_plant": e.fruit_load_per_plant,
            "leaves_per_plant": e.leaves_per_plant,
            "buds_per_plant": e.buds_per_plant,
            "open_flowers_per_plant": e.open_flowers_per_plant,
            "stem_length_cm": e.stem_length_cm,
            "flower_diameter_cm": e.flower_diameter_cm,
            "harvest_total": e.harvest_total,
            "harvest_marketable": e.harvest_marketable,
            "marketable_pct": marketable_pct,
        },
        "irrigation": irrigation,
        "dsv_7day_partial": rolling_dsv,
        "alerts": alerts,
        "quality": quality,
        "daily_history": days,
        "last_scout": scout,
        "last_spore_cam": spore_data,
        "spatial_nodes": spatial_nodes,
        "approval_required": True,
        "rule_version": "2.0.0-unified",
    }
    return state, True
