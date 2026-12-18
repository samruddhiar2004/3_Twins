"""Multimodal disease early-warning, Spore-Cam CV lesion analyzer, and IPM playbook."""
from __future__ import annotations

import base64
import io
import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from .engine import calc_vpd

ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "ml" / "artifacts"

DISEASE_PLAYBOOK: dict[str, dict[str, Any]] = {
    "early_blight": {
        "crops": ["tomato"],
        "pathogen": "Alternaria solani",
        "favorable_env": "18-29°C with repeated leaf wetness / FAST DSV >= 15",
        "preventive": [
            "Maintain drip irrigation (avoid overhead wetting) and prune lower senescent leaves for airflow.",
            "Ensure balanced K and Ca nutrition to strengthen foliar cell walls.",
        ],
        "corrective": [
            "Remove infected lower leaflets into sealed bags; verify diagnosis via local KVK/agronomist.",
            "Apply CIB&RC-approved bio-fungicide (e.g., Trichoderma/Bacillus) or labeled contact/systemic fungicide strictly under FRAC rotation and PHI.",
        ],
    },
    "late_blight": {
        "crops": ["tomato"],
        "pathogen": "Phytophthora infestans",
        "favorable_env": "16-26°C, RH >= 90%, >= 10 consecutive wet hours",
        "preventive": [
            "Increase polyhouse venting before dusk to avoid dew point condensation; widen open-field bed drainage.",
            "Monitor Spore Cam hourly during cool post-monsoon/winter fog.",
        ],
        "corrective": [
            "Urgent field scouting across hotspots; rogue heavily infected plants.",
            "Escalate immediately to agronomist for label-verified oomycete management.",
        ],
    },
    "botrytis_grey_mould": {
        "crops": ["gerbera", "tomato", "capsicum"],
        "pathogen": "Botrytis cinerea",
        "favorable_env": "15-25°C, RH >= 85%, >= 8h wet petals/wounds",
        "preventive": [
            "Keep gerbera crowns 1-2 cm above dry media; avoid evening watering and horizontal air stagnation.",
            "Sanitize pruning shears between beds and remove dead flower stubs.",
        ],
        "corrective": [
            "Harvest/remove infected buds and senescent petals carefully without shaking spores.",
            "Dehumidify/ventilate polyhouse and apply authorized targeted biocontrol/fungicide per label.",
        ],
    },
    "powdery_mildew": {
        "crops": ["capsicum", "tomato", "gerbera"],
        "pathogen": "Leveillula taurica / Oidium spp.",
        "favorable_env": "18-28°C, dense canopy, moderate-to-high VPD fluctuations (no free water needed)",
        "preventive": [
            "Avoid excessive nitrogen lushness and maintain canopy spacing/pruning.",
            "Monitor undersides of mid-canopy leaves with Spore Cam / hand lens.",
        ],
        "corrective": [
            "Remove severely dusted leaves; evaluate sulfur/potassium bicarbonate/authorized bio-agents (check crop safety & temp <30°C).",
        ],
    },
    "phytophthora_blight": {
        "crops": ["capsicum", "gerbera"],
        "pathogen": "Phytophthora capsici / P. cryptogea",
        "favorable_env": "Root-zone saturation, warm wet soil, poor bed drainage",
        "preventive": [
            "Use 30 cm raised beds, porous media, and prevent soil VWC from reaching saturation.",
            "Keep drip emitters 3-5 cm clear of gerbera crown / pepper collar.",
        ],
        "corrective": [
            "Suspend irrigation on affected zone immediately; isolate bed drainage and submit root sample for lab confirmation.",
        ],
    },
    "leaf_curl_virus": {
        "crops": ["tomato", "capsicum"],
        "pathogen": "Begomovirus (ToLCV / ChiLCV) — Whitefly vector",
        "favorable_env": "Warm dry weather favoring Bemisia tabaci migration",
        "preventive": [
            "40-mesh insect-proof polyhouse nets, yellow sticky traps, and weed host removal around perimeter.",
        ],
        "corrective": [
            "Virus cannot be cured chemically: rogue symptomatic plants early and manage whitefly vector under IPM guidelines.",
        ],
    },
    "healthy": {
        "crops": ["tomato", "capsicum", "gerbera"],
        "pathogen": "None detected",
        "favorable_env": "Balanced climate & root-zone VWC/EC",
        "preventive": ["Continue routine weekly scouting and clean sanitation."],
        "corrective": ["No intervention required."],
    },
}


@lru_cache(maxsize=1)
def _load_disease_models() -> dict[str, Any]:
    path = ART_DIR / "disease_models.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def predict_environmental_risk(
    crop: str,
    system: str,
    air_temp_c: float,
    rh_pct: float,
    leaf_wet_hours: float = 0.0,
    spore_count_m3: float = 50.0,
) -> dict[str, Any]:
    """Compute 72-hour early-warning disease probability from weather + Spore Cam count."""
    vpd = calc_vpd(air_temp_c, rh_pct)
    key = f"{crop}_{system}"
    models = _load_disease_models()
    if key in models:
        m = models[key]
        x = np.array([air_temp_c, rh_pct, vpd, leaf_wet_hours, spore_count_m3], dtype=float)
        z = (x - np.array(m["mean"])) / np.array(m["scale"])
        logit = float(np.dot(z, np.array(m["coef"])) + m["intercept"])
        prob = 1.0 / (1.0 + math.exp(-max(-30.0, min(30.0, logit))))
        metrics = m["metrics"]
    else:
        prob = min(0.95, max(0.05, 0.15 + 0.05 * leaf_wet_hours + 0.0005 * spore_count_m3))
        metrics = {}

    suspected = "healthy"
    if prob >= 0.45:
        if crop == "gerbera":
            suspected = "botrytis_grey_mould" if rh_pct >= 80 else "powdery_mildew"
        elif crop == "tomato":
            suspected = "late_blight" if (15 <= air_temp_c <= 25 and leaf_wet_hours >= 8) else "early_blight"
        else:
            suspected = "phytophthora_blight" if rh_pct >= 82 else "powdery_mildew"

    pb = DISEASE_PLAYBOOK[suspected]
    return {
        "crop": crop,
        "system": system,
        "risk_probability_72h": round(prob, 3),
        "risk_level": "HIGH" if prob >= 0.70 else ("MODERATE" if prob >= 0.40 else "LOW"),
        "primary_threat": suspected,
        "vpd_kpa": round(vpd, 3),
        "model_metrics": metrics,
        "preventive_measures": pb["preventive"],
        "corrective_measures": pb["corrective"],
    }


def analyze_crop_image(
    image_bytes: bytes,
    crop: str = "tomato",
    system: str = "greenhouse",
    air_temp_c: float = 25.0,
    rh_pct: float = 75.0,
    leaf_wet_hours: float = 4.0,
    spore_count_m3: float = 120.0,
) -> dict[str, Any]:
    """Analyze Spore-Cam / leaf image for necrotic/mildew/chlorotic lesions, severity %, and multimodal fusion."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB").resize((256, 256))
    arr = np.asarray(img, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Excess Green Index (ExG) separates plant tissue from background
    exg = 2.0 * g - r - b
    foliage_mask = (exg > 0.03) | ((g > 0.22) & (r > 0.15) & (b < 0.45))
    total_leaf_px = int(np.sum(foliage_mask))
    if total_leaf_px < 200:
        foliage_mask = np.ones((256, 256), dtype=bool)
        total_leaf_px = 256 * 256

    # Color-pathology indicators on foliage
    necrotic_mask = foliage_mask & (r > g * 0.92) & (r < 0.55) & (g < 0.42) & (b < 0.35)
    chlorotic_mask = foliage_mask & (r > 0.50) & (g > 0.48) & (b < 0.35) & ((r - g) < 0.22)
    powdery_mask = foliage_mask & (r > 0.68) & (g > 0.68) & (b > 0.65) & (np.abs(r - g) < 0.08)

    necrotic_pct = 100.0 * float(np.sum(necrotic_mask)) / total_leaf_px
    chlorotic_pct = 100.0 * float(np.sum(chlorotic_mask)) / total_leaf_px
    powdery_pct = 100.0 * float(np.sum(powdery_mask)) / total_leaf_px
    severity_pct = round(min(100.0, necrotic_pct + 0.7 * powdery_pct + 0.4 * chlorotic_pct), 2)

    # Classify dominant visual syndrome
    if severity_pct < 2.0:
        visual_class = "healthy"
        vis_conf = 0.91
    elif powdery_pct >= max(necrotic_pct, chlorotic_pct):
        visual_class = "powdery_mildew"
        vis_conf = min(0.95, 0.62 + powdery_pct / 40.0)
    elif chlorotic_pct > necrotic_pct * 1.35:
        visual_class = "leaf_curl_virus" if crop in ("tomato", "capsicum") else "botrytis_grey_mould"
        vis_conf = min(0.90, 0.58 + chlorotic_pct / 45.0)
    else:
        if crop == "gerbera":
            visual_class = "botrytis_grey_mould"
        elif crop == "capsicum":
            visual_class = "phytophthora_blight"
        else:
            visual_class = "late_blight" if (air_temp_c <= 24 and rh_pct >= 85) else "early_blight"
        vis_conf = min(0.96, 0.65 + necrotic_pct / 35.0)

    # Create lesion segmentation heatmap overlay PNG
    overlay = (arr * 255.0).astype(np.uint8)
    overlay[necrotic_mask] = [235, 55, 45]
    overlay[powdery_mask] = [245, 245, 255]
    overlay[chlorotic_mask] = [245, 200, 40]
    buf = io.BytesIO()
    Image.fromarray(overlay).save(buf, format="PNG")
    overlay_b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    env = predict_environmental_risk(crop, system, air_temp_c, rh_pct, leaf_wet_hours, spore_count_m3)
    fused_risk = round(min(0.99, 0.45 * env["risk_probability_72h"] + 0.55 * (0.1 if visual_class == "healthy" else vis_conf)), 3)

    if severity_pct < 2.0:
        sev_grade = "Healthy (<2%)"
    elif severity_pct < 8.0:
        sev_grade = "Early / Trace (2-8%)"
    elif severity_pct < 20.0:
        sev_grade = "Moderate (8-20%)"
    else:
        sev_grade = "Severe (>20%)"

    pb = DISEASE_PLAYBOOK.get(visual_class, DISEASE_PLAYBOOK["healthy"])
    return {
        "crop": crop,
        "system": system,
        "detected_class": visual_class,
        "pathogen": pb["pathogen"],
        "visual_confidence": round(vis_conf, 3),
        "severity_pct": severity_pct,
        "severity_grade": sev_grade,
        "breakdown_pct": {
            "necrotic_lesions": round(necrotic_pct, 2),
            "powdery_spores": round(powdery_pct, 2),
            "chlorosis_halo": round(chlorotic_pct, 2),
        },
        "environmental_risk_72h": env["risk_probability_72h"],
        "fused_disease_risk": fused_risk,
        "preventive_measures": pb["preventive"],
        "corrective_measures": pb["corrective"],
        "overlay_png_base64": overlay_b64,
        "note": "Computer-vision lesion & spectral heuristic; confirm pathogen in lab before chemical intervention.",
    }
