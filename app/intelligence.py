"""Scientific intelligence modules: microclimate forecasting, anomaly detection,
SporeCam microscopic spore-trap simulation/classification, and grounded AI Agronomist RAG."""
from __future__ import annotations

import base64
import io
import math
from datetime import datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
from PIL import Image, ImageDraw

from .config_loader import load_crop_config, load_farms, load_soils
from .engine import calc_vpd

TZ = ZoneInfo("Asia/Kolkata")

PATHOGEN_LIBRARY: dict[str, dict[str, Any]] = {
    "alternaria_solani": {
        "name": "Alternaria solani (Early Blight)",
        "crops": ["tomato", "capsicum"],
        "spore_morphology": "Muriform dark-brown club-shaped conidia with longitudinal/transverse septa (150–300 µm)",
        "threshold_spores_m3": 250,
        "favorable_temp_c": [18, 29],
        "favorable_rh_pct": 80,
        "note": "Airborne conidia load indicates inoculum presence; infection requires leaf wetness / FAST DSV >= 15.",
    },
    "botrytis_cinerea": {
        "name": "Botrytis cinerea (Grey Mould)",
        "crops": ["gerbera", "tomato", "capsicum"],
        "spore_morphology": "Ovoid hyaline-grey conidia borne in characteristic grape-like clusters on branched conidiophores",
        "threshold_spores_m3": 200,
        "favorable_temp_c": [15, 25],
        "favorable_rh_pct": 85,
        "note": "High spore counts + wet petals or crown collar condensation escalate bud/flower blight risk.",
    },
    "oidium_powdery_mildew": {
        "name": "Leveillula taurica / Oidium spp. (Powdery Mildew)",
        "crops": ["capsicum", "tomato", "gerbera"],
        "spore_morphology": "Ellipsoid to barrel-shaped hyaline conidia singly or in short chains",
        "threshold_spores_m3": 180,
        "favorable_temp_c": [18, 28],
        "favorable_rh_pct": 65,
        "note": "Germinates across moderate RH without free water; inspect mid-canopy abaxial leaf surfaces.",
    },
}


def get_pathogen_library() -> list[dict[str, Any]]:
    return [{"id": k, **v} for k, v in PATHOGEN_LIBRARY.items()]


def forecast_microclimate(twin: dict[str, Any], horizon_hours: int = 24) -> dict[str, Any]:
    """Generate a calibrated 24h diurnal physics projection anchored on the current twin state."""
    crop = twin["crop"]
    system = twin["system"]
    cfg = load_crop_config(crop, system)
    clim = cfg["climate"]
    base_now = datetime.now(timezone.utc)

    t_cur = twin.get("air_temp_c")
    rh_cur = twin.get("rh_pct")
    vwc_cur = twin.get("soil_vwc")
    co2_cur = twin.get("co2_ppm") or (560.0 if system == "greenhouse" else 418.0)

    if t_cur is None or rh_cur is None:
        return {
            "field_id": twin["field_id"],
            "horizon_hours": horizon_hours,
            "status": "UNAVAILABLE",
            "reason": "Missing current air temperature or relative humidity telemetry; forecast withheld rather than fabricated.",
            "points": [],
            "provenance": "simulated_forecast",
        }

    t_opt_mid = float(np.mean(clim["day_temp_opt_c"]))
    rh_opt_mid = float(np.mean(clim["rh_opt_pct"]))
    t_offset = float(t_cur) - t_opt_mid
    rh_offset = float(rh_cur) - rh_opt_mid
    vwc_val = float(vwc_cur) if vwc_cur is not None else float(twin["farm"]["fc"]) * 0.85

    points = []
    for step_h in range(0, horizon_hours + 1, 3):
        ts = base_now + timedelta(hours=step_h)
        hr = ts.astimezone(TZ).hour + ts.astimezone(TZ).minute / 60.0
        diurnal = 0.5 * (1.0 - math.cos(2.0 * math.pi * (hr - 5.0) / 24.0))
        damp = math.exp(-step_h / 18.0)
        t_min_base = float(np.mean(clim["night_temp_opt_c"]))
        t_max_base = float(np.mean(clim["day_temp_opt_c"]))

        temp_pred = round(t_min_base + (t_max_base - t_min_base) * diurnal + t_offset * damp * 0.55, 2)
        rh_pred = round(max(25.0, min(98.0, rh_opt_mid + 11.0 * (1.0 - diurnal) - 7.0 * diurnal + rh_offset * damp * 0.5)), 1)
        vpd_pred = round(calc_vpd(temp_pred, rh_pred), 3)
        co2_pred = round((700.0 - 150.0 * diurnal if system == "greenhouse" else 418.0) + (float(co2_cur) - 520.0) * damp * 0.3, 0)
        vwc_pred = round(max(twin["farm"]["pwp"], vwc_val - 0.0022 * step_h * (0.6 + diurnal)), 4)

        uncertainty_t = round(0.5 + 0.06 * step_h, 2)
        uncertainty_rh = round(2.0 + 0.18 * step_h, 1)
        points.append(
            {
                "hour_offset": step_h,
                "timestamp": ts.isoformat(),
                "label": ts.astimezone(TZ).strftime("%H:%M"),
                "temp_c": temp_pred,
                "temp_band_c": [round(temp_pred - uncertainty_t, 2), round(temp_pred + uncertainty_t, 2)],
                "rh_pct": rh_pred,
                "rh_band_pct": [round(max(15.0, rh_pred - uncertainty_rh), 1), round(min(100.0, rh_pred + uncertainty_rh), 1)],
                "vpd_kpa": vpd_pred,
                "co2_ppm": co2_pred,
                "soil_vwc": vwc_pred,
                "rain_prob_pct": 18 if system == "open_field" and rh_pred > 78 else (4 if system == "open_field" else 0),
            }
        )

    return {
        "field_id": twin["field_id"],
        "crop": crop,
        "system": system,
        "horizon_hours": horizon_hours,
        "status": "OK",
        "model_name": "Diurnal Physics-Calibrated Short-Term Predictor",
        "confidence_note": f"Uncertainty widens linearly with horizon (±0.5–1.9°C over {horizon_hours}h).",
        "provenance": "simulated_forecast",
        "points": points,
    }


def detect_sensor_anomalies(twin: dict[str, Any]) -> dict[str, Any]:
    """Identify disconnected/missing sensors (never coerced to 0), sudden telemetry jumps, and abnormal spores."""
    anomalies: list[dict[str, Any]] = []
    sensors = [
        ("air_temp_c", "Canopy Air Temp", "°C"),
        ("rh_pct", "Relative Humidity", "%"),
        ("soil_vwc", "Root-Zone Soil VWC", "m³/m³"),
        ("root_ec_ds_m", "Root-Zone EC", "dS/m"),
        ("root_ph", "Root-Zone pH", "pH"),
        ("par_umol_m2_s", "PAR Quantum Sensor", "µmol/m²/s"),
    ]
    missing_count = 0
    for key, label, unit in sensors:
        val = twin.get(key)
        if val is None:
            missing_count += 1
            anomalies.append(
                {
                    "code": "SENSOR_DISCONNECTED",
                    "severity": "warning",
                    "sensor": label,
                    "metric_key": key,
                    "observed": "UNAVAILABLE (null)",
                    "expected": f"Valid numeric {unit}",
                    "explanation": f"{label} reading is missing/disconnected; withheld from calculations rather than coerced to 0.",
                }
            )

    hist = twin.get("history") or []
    if len(hist) >= 2:
        prev, cur = hist[-2], hist[-1]
        if prev.get("air_temp_c") is not None and cur.get("air_temp_c") is not None:
            dt = round(cur["air_temp_c"] - prev["air_temp_c"], 2)
            if abs(dt) >= 4.5:
                anomalies.append(
                    {
                        "code": "RAPID_THERMAL_SHIFT",
                        "severity": "warning",
                        "sensor": "Aspirated Canopy Climate Node",
                        "metric_key": "air_temp_c",
                        "observed": f"{dt:+.2f} °C / step",
                        "expected": "|ΔT| < 4.5 °C / step",
                        "explanation": "Abrupt temperature swing detected relative to previous telemetry interval.",
                    }
                )
        if prev.get("soil_vwc") is not None and cur.get("soil_vwc") is not None:
            dv = round(cur["soil_vwc"] - prev["soil_vwc"], 4)
            if dv <= -0.05:
                anomalies.append(
                    {
                        "code": "SUDDEN_VWC_DROP",
                        "severity": "high",
                        "sensor": "METER TEROS-12 Root Probe",
                        "metric_key": "soil_vwc",
                        "observed": f"{dv:+.4f} m³/m³",
                        "expected": "Gradual depletion",
                        "explanation": "Rapid root-zone moisture drop; inspect drip lateral pressure or emitter blockage.",
                    }
                )

    spore = twin.get("last_spore_cam") or {}
    scnt = spore.get("spore_count_m3")
    if scnt is not None and scnt >= 450:
        anomalies.append(
            {
                "code": "ABNORMAL_SPORE_LOAD",
                "severity": "high",
                "sensor": "SporeCam Cyclone Air Sampler",
                "metric_key": "spore_count_m3",
                "observed": f"{scnt} spores/m³",
                "expected": "< 250 spores/m³ baseline",
                "explanation": "Elevated airborne fungal inoculum detected; verify wet-leaf hours before escalating risk.",
            }
        )

    ec = twin.get("root_ec_ds_m")
    if ec is not None and ec >= twin["farm"].get("ec_alert_ds_m", 3.0):
        anomalies.append(
            {
                "code": "SALINITY_EC_DRIFT",
                "severity": "high",
                "sensor": "Inline Root EC Probe",
                "metric_key": "root_ec_ds_m",
                "observed": f"{ec} dS/m",
                "expected": f"< {twin['farm'].get('ec_alert_ds_m', 3.0)} dS/m",
                "explanation": "Root-zone salinity exceeds crop threshold; review leach fraction.",
            }
        )

    return {
        "field_id": twin["field_id"],
        "status": "ANOMALY_DETECTED" if anomalies else "NOMINAL",
        "anomaly_count": len(anomalies),
        "disconnected_sensors": missing_count,
        "anomalies": anomalies,
        "data_quality": "DEGRADED_MISSING_SENSORS" if missing_count > 0 else ("FRESH_SIMULATED" if twin.get("fresh") else "STALE"),
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


def generate_spore_microscope_image(crop: str = "tomato", scenario: str = "normal") -> tuple[bytes, dict[str, Any]]:
    """Synthesize a realistic 400x optical microscope Spore-Cam trap slide with distinct conidia shapes."""
    rng = np.random.default_rng(abs(hash(("micro", crop, scenario))) % 2**31)
    img = Image.new("RGB", (260, 260), (238, 241, 234))
    draw = ImageDraw.Draw(img)

    # Subtle microscope glass grain & calibration grid reticle
    for x in range(0, 260, 52):
        draw.line([(x, 0), (x, 260)], fill=(224, 228, 220), width=1)
        draw.line([(0, x), (260, x)], fill=(224, 228, 220), width=1)
    draw.ellipse((8, 8, 252, 252), outline=(185, 192, 182), width=2)

    # Determine dominant pathogen category
    if scenario in ("spore_outbreak", "monsoon_blight"):
        if crop == "gerbera":
            cat = "botrytis_cinerea"
            count_est = int(rng.integers(520, 880))
        elif crop == "capsicum":
            cat = "oidium_powdery_mildew"
            count_est = int(rng.integers(410, 740))
        else:
            cat = "alternaria_solani"
            count_est = int(rng.integers(480, 820))
    else:
        cat = "baseline_mixed"
        count_est = int(rng.integers(45, 125))

    n_draw = 28 if cat != "baseline_mixed" else 7
    boxes = []
    for i in range(n_draw):
        cx, cy = int(rng.integers(36, 224)), int(rng.integers(36, 224))
        if cat == "alternaria_solani":
            # Elongated dark-brown septate club-shaped conidia
            draw.ellipse((cx - 12, cy - 5, cx + 12, cy + 5), fill=(86, 54, 34), outline=(52, 30, 18))
            draw.line([(cx - 4, cy - 4), (cx - 4, cy + 4)], fill=(52, 30, 18), width=1)
            draw.line([(cx + 3, cy - 4), (cx + 3, cy + 4)], fill=(52, 30, 18), width=1)
            draw.line([(cx + 11, cy), (cx + 19, cy - 2)], fill=(86, 54, 34), width=2)
        elif cat == "botrytis_cinerea":
            # Grape-like clusters of ovoid grey-brown conidia
            for dx, dy in [(0, 0), (7, -4), (-6, 5), (6, 6), (-5, -5)]:
                draw.ellipse((cx + dx - 4, cy + dy - 3, cx + dx + 4, cy + dy + 3), fill=(128, 120, 114), outline=(72, 68, 64))
        elif cat == "oidium_powdery_mildew":
            # Short chains of translucent barrel-shaped conidia
            for k in range(3):
                draw.rounded_rectangle((cx + k * 9 - 10, cy - 4, cx + k * 9 - 2, cy + 4), radius=2, fill=(214, 222, 226), outline=(110, 130, 145))
        else:
            # Sparse harmless dust/pollen grains
            draw.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=(165, 174, 152), outline=(120, 128, 110))
        if i < 6 and cat != "baseline_mixed":
            boxes.append([cx - 15, cy - 10, cx + 20, cy + 10])

    # Scale bar 50 um
    draw.line([(184, 238), (232, 238)], fill=(37, 43, 39), width=3)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    meta = {
        "candidate_category": cat if cat != "baseline_mixed" else "inert_pollen_saprophytes",
        "pathogen_label": PATHOGEN_LIBRARY[cat]["name"] if cat in PATHOGEN_LIBRARY else "Inert Pollen / Saprophytes (Baseline)",
        "estimated_spores_m3": count_est,
        "confidence": 0.87 if cat != "baseline_mixed" else 0.91,
        "image_quality": "400x Brightfield · Sharp Focus (Simulated Trap Slide)",
        "scientific_disclaimer": "Spore detection measures airborne inoculum concentration only; it does NOT confirm plant infection without leaf symptoms and conducive wetness.",
        "slide_png_base64": base64.b64encode(buf.getvalue()).decode("ascii"),
        "provenance": "simulated_spore_microscopy",
    }
    return buf.getvalue(), meta


def answer_agronomy_question(
    question: str,
    gh_twins: dict[str, dict[str, Any]],
    of_twins: dict[str, dict[str, Any]],
    active_field_id: str,
) -> dict[str, Any]:
    """Structured-data RAG assistant grounded strictly in observed/simulated twin telemetry & configs."""
    q = (question or "").strip().lower()
    all_twins = {t["field_id"]: t for t in [*gh_twins.values(), *of_twins.values()]}
    active = all_twins.get(active_field_id) or next(iter(all_twins.values()))
    soils = load_soils()

    evidence: list[dict[str, str]] = []
    actions: list[str] = []
    answer_lines: list[str] = []

    if any(w in q for w in ("moisture", "vwc", "dry", "irrigation", "water", "low soil")):
        low_plots = []
        for t in all_twins.values():
            vwc = t.get("soil_vwc")
            fc = t["farm"]["fc"]
            pwp = t["farm"]["pwp"]
            trig = round(fc - 0.35 * (fc - pwp), 3)
            if vwc is None:
                evidence.append({"source": "Sensor Quality Check", "detail": f"{t['farm_name']}: VWC reading unavailable (disconnected)."})
            else:
                evidence.append({
                    "source": "Simulated Telemetry",
                    "detail": f"{t['farm_name']} ({t['system']}): VWC {vwc} m³/m³ (trigger ≤ {trig}, FC {fc}), Water Ref {t['irrigation'].get('gross_l_reference')} L/d.",
                })
                if vwc <= trig:
                    low_plots.append(f"{t['farm_name']} ({vwc} m³/m³)")
        if low_plots:
            answer_lines.append(f"Plots at or below moisture depletion trigger: {', '.join(low_plots)}.")
            actions.append("Schedule drip pulse irrigation after Agronomist Lead sign-off.")
        else:
            answer_lines.append(
                f"All connected zones sit above depletion trigger. For {active['farm_name']}, "
                f"current VWC is {active.get('soil_vwc')} m³/m³ (Ks={active['irrigation'].get('water_stress_ks')}) "
                f"with daily reference demand {active['irrigation'].get('gross_l_reference')} L/day."
            )
            actions.append("Maintain stage-calibrated drip scheduling; avoid over-saturation.")

    elif any(w in q for w in ("spore", "disease", "blight", "botrytis", "mildew", "gerbera zone", "inspection", "alert")):
        risky = []
        for t in all_twins.values():
            sc = (t.get("last_spore_cam") or {}).get("spore_count_m3", 0)
            rk = round((t.get("disease_risk") or {}).get("risk_probability_72h", 0) * 100)
            threat = (t.get("disease_risk") or {}).get("primary_threat")
            evidence.append({
                "source": "Simulated SporeCam + Weather Model",
                "detail": f"{t['farm_name']}: {sc} spores/m³, 72h risk {rk}% ({threat}), Leaf Wet: {'YES' if t.get('leaf_wet') else 'NO'}.",
            })
            if sc >= 250 or rk >= 35 or len(t.get("alerts") or []) > 0:
                risky.append((t["farm_name"], sc, rk, threat))
        if risky:
            top = sorted(risky, key=lambda x: x[2], reverse=True)
            summary = "; ".join(f"{n} ({sc}/m³, {rk}% risk — {th})" for n, sc, rk, th in top[:3])
            answer_lines.append(f"Priority zones requiring physical scouting: {summary}.")
            answer_lines.append("Note: SporeCam detects airborne inoculum only — verify leaf/petal lesions before any fungicide spray.")
            actions.append("Scout high-risk beds first, inspect crown/lower canopy wetness, and require human approval for any chemical treatment.")
        else:
            answer_lines.append("Airborne spore concentrations across all greenhouse and open-field sensors remain at baseline (< 250 spores/m³) with LOW 72h environmental risk.")
            actions.append("Continue routine SporeCam microscope checks and preventive airflow management.")

    elif any(w in q for w in ("vpd", "temp", "humidity", "climate", "weather", "outside range")):
        cfg = load_crop_config(active["crop"], active["system"])["climate"]
        evidence.append({
            "source": "Simulated Telemetry",
            "detail": f"{active['farm_name']}: Temp {active.get('air_temp_c')}°C (opt {cfg['day_temp_opt_c']}), RH {active.get('rh_pct')}% (opt {cfg['rh_opt_pct']}), VPD {active.get('vpd_kpa')} kPa (opt {cfg['vpd_opt_kpa']}).",
        })
        vpd = active.get("vpd_kpa")
        lo, hi = cfg["vpd_opt_kpa"]
        if vpd is not None and vpd > hi:
            answer_lines.append(f"VPD in {active['farm_name']} is elevated ({vpd} kPa > target {lo}–{hi} kPa) due to high temperature ({active.get('air_temp_c')}°C) and lower relative humidity ({active.get('rh_pct')}%), closing stomata and slowing transpiration.")
            actions.append("Activate evaporative cooling pads / shade screen (human-confirmed) to bring VPD back below target.")
        elif vpd is not None and vpd < lo:
            answer_lines.append(f"VPD in {active['farm_name']} is low ({vpd} kPa < target {lo}–{hi} kPa), indicating high humidity ({active.get('rh_pct')}%) and increased condensation/Botrytis risk.")
            actions.append("Open ridge vents and run horizontal airflow fans to raise VPD.")
        else:
            answer_lines.append(f"Microclimate in {active['farm_name']} is inside target: {active.get('air_temp_c')}°C, {active.get('rh_pct')}% RH, VPD {vpd} kPa (configured {lo}–{hi} kPa).")
            actions.append("Maintain current ventilation & cooling setpoints.")

    elif any(w in q for w in ("compare", "greenhouse vs", "open-field", "open field", "yield", "harvest")):
        crop = active["crop"]
        gh_c = next((t for t in gh_twins.values() if t["crop"] == crop), None)
        of_c = next((t for t in of_twins.values() if t["crop"] == crop), None)
        if gh_c and of_c:
            gp = gh_c["yield_forecast"]["prediction"]
            op = of_c["yield_forecast"]["prediction"]
            evidence.append({
                "source": "ML Yield Prediction (GBR + Ridge)",
                "detail": f"Greenhouse {crop}: {gp['predicted_yield']} {gp['unit']} ({gp['predicted_marketable_pct']}% Gr-A) | Open-Field {crop}: {op['predicted_yield']} {op['unit']} ({op['predicted_marketable_pct']}% Gr-A).",
            })
            answer_lines.append(
                f"For {crop.title()}, Greenhouse ({gh_c['farm_name']}, DAT {gh_c['dat']} · {gh_c['stage']}) forecasts {gp['predicted_yield']} {gp['unit']} "
                f"versus Open-Field ({of_c['farm_name']}, DAT {of_c['dat']} · {of_c['stage']}) at {op['predicted_yield']} {op['unit']} — driven by buffered VPD, higher DLI control, and lower weather stress."
            )
            answer_lines.append(f"Stage status: {active['stage']} (DAT {active['dat']}); soil medium is {soils.get(active['farm']['soil_type'], {}).get('name', active['farm']['soil_type'])}.")
            actions.append("Use the AI Intelligence tab to run scenario optimization before adjusting setpoints.")
    else:
        # General performance summary for active crop / tomato
        target = next((t for t in all_twins.values() if t["crop"] in q), active)
        pred = target["yield_forecast"]["prediction"]
        alerts = target.get("alerts") or []
        evidence.append({
            "source": "Simulated Telemetry",
            "detail": f"{target['farm_name']} ({target['system']}): Temp {target.get('air_temp_c')}°C, RH {target.get('rh_pct')}%, VWC {target.get('soil_vwc')}, EC {target.get('root_ec_ds_m')} dS/m.",
        })
        evidence.append({
            "source": "ML Prediction",
            "detail": f"Yield forecast {pred['predicted_yield']} {pred['unit']} | 72h Disease Risk {round((target.get('disease_risk') or {}).get('risk_probability_72h', 0) * 100)}%.",
        })
        answer_lines.append(
            f"{target['farm_name']} ({target['crop'].title()}, stage: {target['stage']} · DAT {target['dat']}) is operating at {target.get('air_temp_c')}°C, "
            f"{target.get('rh_pct')}% RH, VPD {target.get('vpd_kpa')} kPa, and root VWC {target.get('soil_vwc')} m³/m³."
        )
        answer_lines.append(
            f"Projected yield is {pred['predicted_yield']} {pred['unit']} with {len(alerts)} active alert(s)."
        )
        actions.append(alerts[0]["action"] if alerts else "All monitored ranges are nominal; continue scheduled fertigation.")

    return {
        "question": question,
        "active_field_id": active["field_id"],
        "answer": " ".join(answer_lines),
        "evidence": evidence,
        "recommended_actions": actions,
        "safety_notice": "All equipment actuation and chemical interventions require authorized human approval. Telemetry values shown are simulated until live field sensors connect.",
    }
