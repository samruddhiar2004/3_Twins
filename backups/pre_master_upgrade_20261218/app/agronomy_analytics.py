"""Soil suitability, environmental feasibility, and Greenhouse vs Open-Field comparison engine."""
from __future__ import annotations

from typing import Any

from .config_loader import load_crop_config, load_soils
from .engine import calc_vpd


def _band_score(val: float, opt: list[float], tol_min: float, tol_max: float) -> float:
    """Trapezoidal suitability score in [0, 100]: 100 inside opt, linear decay to 0 at tolerance limits."""
    lo, hi = opt[0], opt[1]
    if lo <= val <= hi:
        return 100.0
    if val < lo:
        if val <= tol_min:
            return 0.0
        return round(100.0 * (val - tol_min) / max(1e-6, lo - tol_min), 1)
    if val >= tol_max:
        return 0.0
    return round(100.0 * (tol_max - val) / max(1e-6, tol_max - hi), 1)


def analyze_soil_and_environment(
    crop: str,
    system: str,
    soil_type: str,
    day_temp_c: float,
    night_temp_c: float,
    rh_pct: float,
    soil_ph: float | None = None,
    soil_ec_ds_m: float | None = None,
    dli_mol_m2: float | None = None,
    co2_ppm: float | None = None,
    rain_mm_day: float = 0.0,
) -> dict[str, Any]:
    """Evaluate soil physical/chemical suitability & climate feasibility for a crop×environment."""
    cfg = load_crop_config(crop, system)
    soils = load_soils()
    if soil_type not in soils:
        raise ValueError(f"Unknown soil_type: {soil_type}")
    soil = soils[soil_type]
    clim = cfg["climate"]
    sreq = cfg["soil_requirements"]

    ph = soil_ph if soil_ph is not None else soil["typical_ph"]
    ec = soil_ec_ds_m if soil_ec_ds_m is not None else soil["typical_ec_ds_m"]
    dli = dli_mol_m2 if dli_mol_m2 is not None else sum(clim["dli_opt_mol_m2"]) / 2.0
    co2 = co2_ppm if co2_ppm is not None else (650 if system == "greenhouse" else 415)

    vpd_day = calc_vpd(day_temp_c, rh_pct)
    score_day_t = _band_score(day_temp_c, clim["day_temp_opt_c"], clim["temp_abs_min_c"], clim["temp_abs_max_c"])
    score_night_t = _band_score(night_temp_c, clim["night_temp_opt_c"], clim["temp_abs_min_c"] - 2, clim["day_temp_opt_c"][1])
    score_rh = _band_score(rh_pct, clim["rh_opt_pct"], 25.0, 98.0)
    score_vpd = _band_score(vpd_day, clim["vpd_opt_kpa"], 0.15, 2.5)
    score_ph = _band_score(ph, sreq["ph_opt"], sreq["ph_tol"][0] - 0.5, sreq["ph_tol"][1] + 0.5)
    score_ec = 100.0 if ec <= sreq["ec_opt_ds_m"][1] else max(0.0, round(100.0 * (1.0 - (ec - sreq["ec_opt_ds_m"][1]) / max(0.5, sreq["ec_max_ds_m"] - sreq["ec_opt_ds_m"][1] + 0.8)), 1))
    score_dli = _band_score(dli, clim["dli_opt_mol_m2"], 4.0, 48.0)

    # Drainage & texture suitability
    if soil_type in sreq["preferred_soils"]:
        rank = sreq["preferred_soils"].index(soil_type)
        score_soil_phys = 98.0 - rank * 8.0
    elif soil["drainage_class"] == "imperfect_poor":
        score_soil_phys = 42.0 if crop == "gerbera" else 62.0
    else:
        score_soil_phys = 72.0

    # Rain/weather penalty for open field
    score_weather = 100.0
    if system == "open_field":
        tol_rain = clim.get("rain_tol_mm_day", 25.0)
        if rain_mm_day > tol_rain:
            score_weather = max(20.0, round(100.0 - 2.0 * (rain_mm_day - tol_rain), 1))

    weights = {
        "day_temperature": 0.18,
        "night_temperature": 0.12,
        "humidity_vpd": 0.16,
        "soil_physical_drainage": 0.18,
        "soil_ph": 0.12,
        "soil_ec": 0.10,
        "light_dli": 0.08,
        "weather_exposure": 0.06,
    }
    subscores = {
        "day_temperature": round(score_day_t, 1),
        "night_temperature": round(score_night_t, 1),
        "humidity_vpd": round(0.5 * score_rh + 0.5 * score_vpd, 1),
        "soil_physical_drainage": round(score_soil_phys, 1),
        "soil_ph": round(score_ph, 1),
        "soil_ec": round(score_ec, 1),
        "light_dli": round(score_dli, 1),
        "weather_exposure": round(score_weather, 1),
    }
    overall = round(sum(subscores[k] * weights[k] for k in weights), 1)

    recommendations: list[str] = []
    if score_soil_phys < 75:
        recommendations.append(f"{soil['name']}: construct 30 cm raised beds + blend 25-30% coarse sand/cocopeat/FYM to prevent root hypoxia.")
    if ph < sreq["ph_opt"][0]:
        recommendations.append(f"Soil pH {ph:.2f} is acidic for {crop}; apply agricultural lime/dolomite per buffer pH lab test.")
    elif ph > sreq["ph_opt"][1]:
        recommendations.append(f"Soil pH {ph:.2f} is alkaline; micronutrient (Fe/Zn/Mn/B) chelate availability drops—apply elemental S/gypsum/organic matter and acid-injected drip.")
    if ec > sreq["ec_opt_ds_m"][1]:
        recommendations.append(f"Root EC {ec:.2f} dS/m elevated; apply 15-20% leaching fraction with low-EC irrigation water.")
    if day_temp_c >= clim["heat_repro_c"]:
        recommendations.append("Day temp exceeds reproductive threshold; deploy 50% aluminet shade net, roof ventilation, or evaporative cooling.")
    if system == "greenhouse" and co2 < clim["co2_opt_ppm"][0]:
        recommendations.append(f"CO2 {co2} ppm below greenhouse target ({clim['co2_opt_ppm'][0]}-{clim['co2_opt_ppm'][1]} ppm); improve air exchange or daytime enrichment.")
    if not recommendations:
        recommendations.append("Conditions sit within optimal agronomic envelope; maintain stage-specific irrigation and preventive scouting.")

    # Rank best soils for this crop
    ranked_soils = []
    for sid, sdata in soils.items():
        if system == "open_field" and sid == "cocopeat_perlite_70_30":
            continue
        pref_bonus = 96 - sreq["preferred_soils"].index(sid) * 8 if sid in sreq["preferred_soils"] else (45 if sdata["drainage_class"] == "imperfect_poor" else 74)
        ranked_soils.append({"soil_id": sid, "name": sdata["name"], "suitability_score": pref_bonus, "note": sdata["crop_notes"].get(crop, "")})
    ranked_soils.sort(key=lambda x: x["suitability_score"], reverse=True)

    return {
        "crop": crop,
        "system": system,
        "overall_feasibility_score": overall,
        "feasibility_class": "Optimal" if overall >= 82 else ("Moderate" if overall >= 62 else "Marginal / High Risk"),
        "vpd_day_kpa": round(vpd_day, 3),
        "subscores": subscores,
        "limiting_factors": [k for k, v in subscores.items() if v < 65],
        "soil_ranking_for_crop": ranked_soils,
        "recommendations": recommendations,
        "crop_parameters": {
            "climate": clim,
            "soil_requirements": sreq,
            "cycle_days": cfg["cycle_days"],
            "yield_benchmark": cfg["yield_benchmark"],
        },
    }


def compare_greenhouse_vs_open_field(
    crop: str,
    soil_type: str,
    day_temp_c: float,
    night_temp_c: float,
    rh_pct: float,
    rain_mm_day: float = 0.0,
) -> dict[str, Any]:
    """Side-by-side scientific feasibility and productivity comparison between Greenhouse and Open Field."""
    gh = analyze_soil_and_environment(crop, "greenhouse", soil_type, day_temp_c, night_temp_c, rh_pct, rain_mm_day=0.0)
    of_soil = "red_sandy_loam" if soil_type == "cocopeat_perlite_70_30" else soil_type
    of = analyze_soil_and_environment(crop, "open_field", of_soil, day_temp_c, night_temp_c, rh_pct, rain_mm_day=rain_mm_day)

    gh_bench = gh["crop_parameters"]["yield_benchmark"]
    of_bench = of["crop_parameters"]["yield_benchmark"]

    if crop == "gerbera":
        gh_y, of_y, unit = gh_bench["optimal_stems_m2_yr"], of_bench["optimal_stems_m2_yr"], "stems/m²/yr"
    else:
        gh_y, of_y, unit = gh_bench["optimal_t_ha"], of_bench["optimal_t_ha"], "t/ha"

    return {
        "crop": crop,
        "greenhouse": {
            "feasibility_score": gh["overall_feasibility_score"],
            "feasibility_class": gh["feasibility_class"],
            "optimal_yield": gh_y,
            "yield_unit": unit,
            "marketable_fraction": gh_bench["marketable_fraction_ref"],
            "water_use_efficiency": "High (drip + enclosed microclimate reduces ET losses by 25-40%)",
            "recommendations": gh["recommendations"],
        },
        "open_field": {
            "feasibility_score": of["overall_feasibility_score"],
            "feasibility_class": of["overall_feasibility_class"] if "overall_feasibility_class" in of else of["feasibility_class"],
            "optimal_yield": of_y,
            "yield_unit": unit,
            "marketable_fraction": of_bench["marketable_fraction_ref"],
            "water_use_efficiency": "Moderate (exposed to wind, solar radiation, and rainfall runoff)",
            "recommendations": of["recommendations"],
        },
        "productivity_ratio_gh_vs_of": round(gh_y / max(1e-6, of_y), 2),
        "recommendation_summary": (
            f"Protected greenhouse cultivation yields ~{round(gh_y / max(1e-6, of_y), 2)}x higher marketable output per unit area with superior grade stability, "
            f"whereas open-field cultivation lowers capital cost when ambient climate stays within {of['crop_parameters']['climate']['day_temp_opt_c']}°C."
        ),
    }
