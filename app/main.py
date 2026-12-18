"""Unified Multi-Crop Agricultural Digital Twin FastAPI Application."""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .agronomy_analytics import analyze_soil_and_environment, compare_greenhouse_vs_open_field
from .config_loader import list_crop_configs, load_crop_config, load_cultivars, load_farms, load_soils
from .contract import Telemetry
from .disease_engine import analyze_crop_image, predict_environmental_risk
from .fertigation import solve_fertigation_plan
from .gis_heatmap import build_field_heatmaps, export_google_earth_kml
from .intelligence import (
    answer_agronomy_question,
    detect_sensor_anomalies,
    forecast_microclimate,
    generate_spore_microscope_image,
    get_pathogen_library,
)
from .store import get_store
from .yield_model import optimize_production_conditions, predict_yield
from simulator.engine import generate_spore_cam_image, generate_telemetry_packet

ROOT = Path(__file__).resolve().parents[1]
FRONTEND_DIST = ROOT / "frontend" / "dist"

app = FastAPI(
    title="Multi-Crop Agricultural Digital Twin (Tomato, Capsicum, Gerbera)",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class FeasibilityRequest(BaseModel):
    crop: str
    system: str
    soil_type: str
    day_temp_c: float
    night_temp_c: float
    rh_pct: float
    soil_ph: float | None = None
    soil_ec_ds_m: float | None = None
    dli_mol_m2: float | None = None
    co2_ppm: float | None = None
    rain_mm_day: float = 0.0


class CompareRequest(BaseModel):
    crop: str
    soil_type: str
    day_temp_c: float
    night_temp_c: float
    rh_pct: float
    rain_mm_day: float = 0.0


class FertigationRequest(BaseModel):
    crop: str
    system: str
    dat: int = Field(ge=0, le=800)
    area_m2: float = Field(1000.0, gt=0, le=500000)
    events_per_week: int = Field(3, ge=1, le=21)
    soil_n_credit_kg_ha: float = Field(0.0, ge=0)
    soil_p_credit_kg_ha: float = Field(0.0, ge=0)
    soil_k_credit_kg_ha: float = Field(0.0, ge=0)
    water_ec_ds_m: float = Field(0.4, ge=0, le=5.0)


class YieldRequest(BaseModel):
    crop: str
    system: str
    mean_day_temp_c: float
    mean_vpd_kpa: float
    dli_mol_m2: float
    co2_ppm: float
    soil_ph: float
    root_ec_ds_m: float
    water_stress_ks: float = Field(0.95, ge=0.1, le=1.0)
    npk_adequacy_ratio: float = Field(1.0, ge=0.2, le=1.5)
    disease_pressure_idx: float = Field(0.05, ge=0.0, le=1.0)
    area_m2: float = Field(1000.0, gt=0)


class DiseaseRiskRequest(BaseModel):
    crop: str
    system: str
    air_temp_c: float
    rh_pct: float
    leaf_wet_hours: float = 0.0
    spore_count_m3: float = 50.0


class SimulatorStepRequest(BaseModel):
    field_id: str
    scenario: str = "normal"
    hour_override: float | None = None


class ApprovalRequest(BaseModel):
    field_id: str
    advisory_type: str
    decision: str
    approved_by: str
    notes: str = ""


class AssistantQueryRequest(BaseModel):
    question: str
    field_id: str = "tom-gh-01"


@app.get("/api/v1/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": "2.0.0",
        "mode": "azure_blob" if os.getenv("BLOB_ACCOUNT_URL") else "local_simulation_sqlite",
        "crops": ["tomato", "capsicum", "gerbera"],
        "systems": ["greenhouse", "open_field"],
    }


@app.get("/api/v1/catalog")
def catalog() -> dict[str, Any]:
    return {
        "crop_configs": list_crop_configs(),
        "soils": load_soils(),
        "cultivars": load_cultivars(),
    }


@app.get("/api/v1/fields")
def list_fields() -> list[dict[str, Any]]:
    farms = load_farms()
    store = get_store()
    out = []
    for fid, info in farms.items():
        st = store.get(fid)
        out.append(
            {
                "field_id": fid,
                **info,
                "has_telemetry": st is not None,
                "latest_stage": st["stage"] if st else None,
                "latest_temp_c": st["air_temp_c"] if st else None,
                "latest_vpd_kpa": st["vpd_kpa"] if st else None,
                "alert_count": len(st["alerts"]) if st else 0,
            }
        )
    return out


@app.get("/api/v1/twins/{field_id}")
def get_twin(field_id: str) -> dict[str, Any]:
    farms = load_farms()
    if field_id not in farms:
        raise HTTPException(404, f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    store = get_store()
    st = store.get(field_id)
    if st is None:
        # Auto-seed 8 diurnal hourly points so trend charts and digital twin render immediately
        base_now = datetime.now(timezone.utc)
        for h_back in range(7, -1, -1):
            t_pt = base_now - timedelta(hours=h_back)
            pkt = generate_telemetry_packet(field_id, scenario="normal", ts=t_pt)
            st, _ = store.ingest(pkt, now=base_now)

    fresh = datetime.now(timezone.utc) - datetime.fromisoformat(st["timestamp"]) <= timedelta(hours=2)
    history = store.get_history(field_id, limit=48)
    fert_plan = solve_fertigation_plan(
        st["crop"],
        st["system"],
        st["dat"],
        area_m2=farm["area_m2"],
        irrigation_l_week=(st["irrigation"].get("gross_l_reference") or (farm["area_m2"] * 2.5)) * 7.0,
    )
    y_pred = predict_yield(
        st["crop"],
        st["system"],
        mean_day_temp_c=st["air_temp_c"],
        mean_vpd_kpa=st["vpd_kpa"],
        dli_mol_m2=(st.get("par_umol_m2_s") or 500) * 0.032,
        co2_ppm=st.get("co2_ppm") or 420.0,
        soil_ph=st.get("root_ph") or 6.3,
        root_ec_ds_m=st.get("root_ec_ds_m") or 1.6,
        water_stress_ks=st["irrigation"].get("water_stress_ks") or 0.95,
        npk_adequacy_ratio=1.0,
        disease_pressure_idx=min(0.6, (st.get("last_spore_cam") or {}).get("foliar_lesion_pct", 0.5) / 20.0),
        area_m2=farm["area_m2"],
    )
    spore = st.get("last_spore_cam") or {}
    dis_risk = predict_environmental_risk(
        st["crop"],
        st["system"],
        st["air_temp_c"],
        st["rh_pct"],
        leaf_wet_hours=6.0 if st.get("leaf_wet") else 1.5,
        spore_count_m3=spore.get("spore_count_m3", 60.0),
    )
    clean_state = {k: v for k, v in st.items() if k != "daily_history"}
    clean_state["fresh"] = fresh
    clean_state["data_source"] = "simulated_telemetry"
    clean_state["farm"] = farm
    clean_state["crop_config"] = load_crop_config(st["crop"], st["system"])
    clean_state["history"] = history
    clean_state["fertigation_plan"] = fert_plan
    clean_state["yield_forecast"] = y_pred
    clean_state["disease_risk"] = dis_risk

    solar_w = st.get("solar_radiation_w_m2") or 0.0
    solar_kw = round(solar_w * (0.016 if st["system"] == "greenhouse" else 0.0055), 2)
    fan_kw = round(2.2 if (st["system"] == "greenhouse" and st["air_temp_c"] >= 28) else (1.1 if st["system"] == "greenhouse" else 0.0), 2)
    pump_kw = round(1.5 if (st["irrigation"].get("gross_l_reference") or 0) > 0 else 0.3, 2)
    clean_state["energy_summary"] = {
        "solar_generation_kw": solar_kw,
        "fan_cooling_load_kw": fan_kw,
        "pump_fertigation_load_kw": pump_kw,
        "total_load_kw": round(fan_kw + pump_kw + 0.6, 2),
        "net_balance_kw": round(solar_kw - (fan_kw + pump_kw + 0.6), 2),
        "data_source": "simulated_estimate",
    }
    clean_state["media_suitability"] = {
        "active_media": st.get("media", "soil"),
        "nft_recommended_for_crop": False,
        "rationale": (
            "Capsicum uses Cocopeat-Perlite (70:30) substrate troughs with drain return; Tomato & Gerbera use porous raised soil beds. "
            "NFT shallow-channel hydroponics is restricted to the seedling propagation bench because deep-rooted fruiting & crown crops require higher root-zone buffering."
        ),
    }
    clean_state["hardware_devices"] = _build_iot_hardware_inventory(clean_state)
    return clean_state


def _build_iot_hardware_inventory(st: dict[str, Any]) -> list[dict[str, Any]]:
    """Return exact IoT devices deployed and their unambiguous live parameter values."""
    cfg = load_crop_config(st["crop"], st["system"])
    clim = cfg["climate"]
    sreq = cfg["soil_requirements"]
    spore = st.get("last_spore_cam") or {}
    irr = st.get("irrigation") or {}
    fert = st.get("fertigation_plan") or {}
    is_gh = st["system"] == "greenhouse"

    devices = [
        {
            "id": "climate-node",
            "name": "Aspirated Canopy Climate & Gas Node",
            "hardware": "Sensirion SHT35 + MH-Z19B NDIR CO2 + Apogee SQ-500 PAR",
            "protocol": "RS485 Modbus / MQTT -> Azure IoT Hub",
            "location": "Canopy height (1.4 m), center bay" if is_gh else "Plot center mast (1.2 m)",
            "status": "ALERT" if any(a["code"] in ("TEMP_EXTREME", "HEAT_REPRO") for a in st.get("alerts", [])) else "ONLINE",
            "metrics": [
                {"label": "Air Temp", "value": st.get("air_temp_c"), "unit": "°C", "optimal": f"{clim['day_temp_opt_c'][0]}–{clim['day_temp_opt_c'][1]}"},
                {"label": "Rel. Humidity", "value": st.get("rh_pct"), "unit": "%", "optimal": f"{clim['rh_opt_pct'][0]}–{clim['rh_opt_pct'][1]}"},
                {"label": "Air VPD", "value": st.get("vpd_kpa"), "unit": "kPa", "optimal": f"{clim['vpd_opt_kpa'][0]}–{clim['vpd_opt_kpa'][1]}"},
                {"label": "PAR Light", "value": st.get("par_umol_m2_s"), "unit": "µmol/m²/s", "optimal": f"{clim['par_opt_umol_m2_s'][0]}–{clim['par_opt_umol_m2_s'][1]}"},
                {"label": "CO2", "value": st.get("co2_ppm"), "unit": "ppm", "optimal": f"{clim['co2_opt_ppm'][0]}–{clim['co2_opt_ppm'][1]}"},
            ],
        },
        {
            "id": "soil-probe",
            "name": "Dual-Depth Root-Zone Soil & EC/pH Probe",
            "hardware": "METER TEROS-12 (15 cm & 30 cm VWC/EC/Temp) + Inline Root pH",
            "protocol": "SDI-12 -> Edge Gateway",
            "location": "Raised bed root zone (15 cm & 30 cm depth)",
            "status": "ALERT" if any(a["code"] in ("SOIL_DEPLETION", "SOIL_SATURATION", "EC_HIGH") for a in st.get("alerts", [])) else "ONLINE",
            "metrics": [
                {"label": "VWC 15cm", "value": st.get("soil_vwc_15"), "unit": "m³/m³", "optimal": f"{st['farm']['pwp']}–{st['farm']['fc']}"},
                {"label": "VWC 30cm", "value": st.get("soil_vwc_30"), "unit": "m³/m³", "optimal": f"{st['farm']['pwp']}–{st['farm']['fc']}"},
                {"label": "Soil Temp", "value": st.get("soil_temp_c"), "unit": "°C", "optimal": f"{clim['soil_temp_opt_c'][0]}–{clim['soil_temp_opt_c'][1]}"},
                {"label": "Root EC", "value": st.get("root_ec_ds_m"), "unit": "dS/m", "optimal": f"{sreq['ec_opt_ds_m'][0]}–{sreq['ec_opt_ds_m'][1]}"},
                {"label": "Root pH", "value": st.get("root_ph"), "unit": "pH", "optimal": f"{sreq['ph_opt'][0]}–{sreq['ph_opt'][1]}"},
            ],
        },
        {
            "id": "spore-cam",
            "name": "Spore Cam & Thermal Canopy Vision Unit",
            "hardware": "12MP IMX477 RGB + Cyclone Air Spore Sampler + MLX90640 IR",
            "protocol": "RTSP/HTTPS Snapshot -> Blob + ONNX CV",
            "location": "Overhead motorized rail (2.7 m)" if is_gh else "Field weatherproof tripod (2.2 m)",
            "status": "ALERT" if (spore.get("spore_count_m3", 0) >= 450 or spore.get("foliar_lesion_pct", 0) >= 3.0) else "ONLINE",
            "metrics": [
                {"label": "Airborne Spores", "value": spore.get("spore_count_m3", 0), "unit": "spores/m³", "optimal": "< 250"},
                {"label": "Foliar Lesion", "value": spore.get("foliar_lesion_pct", 0), "unit": "%", "optimal": "< 2.0"},
                {"label": "Canopy ΔT", "value": spore.get("canopy_thermal_delta_c", 0), "unit": "°C", "optimal": "-1.5–1.0"},
                {"label": "CV Pathogen", "value": spore.get("dominant_spore_class", "none"), "unit": "", "optimal": "none"},
            ],
        },
        {
            "id": "leaf-wetness",
            "name": "Leaf & Crown Wetness + IR Leaf Temp Sensor",
            "hardware": "PHYTOS-31 Dielectric Leaf Wetness + MLX90614 IR",
            "protocol": "Analog/I2C -> Edge Node",
            "location": "Mid-canopy & Gerbera crown collar",
            "status": "WARN" if (st.get("leaf_wet") or st.get("crown_wet")) else "ONLINE",
            "metrics": [
                {"label": "Leaf Temp", "value": st.get("leaf_temp_c"), "unit": "°C", "optimal": f"{clim['day_temp_opt_c'][0]}–{clim['day_temp_opt_c'][1]}"},
                {"label": "Leaf VPD", "value": st.get("leaf_vpd_kpa"), "unit": "kPa", "optimal": "> 0.2"},
                {"label": "Leaf Wet", "value": "WET" if st.get("leaf_wet") else "DRY", "unit": "", "optimal": "DRY"},
                {"label": "Crown Wet", "value": "WET" if st.get("crown_wet") else "DRY", "unit": "", "optimal": "DRY"},
            ],
        },
        {
            "id": "fertigation-or-aws",
            "name": "A/B Tank Dosatron & Drip Flow Manifold" if is_gh else "Open-Field Automated Weather Station (AWS)",
            "hardware": "Twin 500L A/B Tanks + Inline EC/pH + Pulse Flowmeter" if is_gh else "Ultrasonic Anemometer + Tipping-Bucket Rain + Pyranometer",
            "protocol": "Modbus TCP (Review-Only; No Auto-Dosing)",
            "location": "Polyhouse head-house skid" if is_gh else "Plot perimeter 3.2 m mast",
            "status": "ONLINE",
            "metrics": [
                {"label": "Irrig Ref", "value": irr.get("gross_l_reference"), "unit": "L/day", "optimal": "Stage-linked"},
                {"label": "Water Ks", "value": irr.get("water_stress_ks"), "unit": "0–1", "optimal": "0.90–1.00"},
                {"label": "Feed EC" if is_gh else "Wind", "value": fert.get("estimated_feed_ec_ds_m") if is_gh else st.get("wind_speed_m_s"), "unit": "dS/m" if is_gh else "m/s", "optimal": "1.2–2.4" if is_gh else "< 5.0"},
                {"label": "Tank Schedule" if is_gh else "Rain", "value": f"Wk {fert.get('week', '--')}" if is_gh else (st.get("rain_mm_hr") or 0), "unit": "" if is_gh else "mm/h", "optimal": "A/B Split" if is_gh else "< 15"},
            ],
        },
    ]
    for d in devices:
        d["data_source"] = "Simulated telemetry"
        d["last_updated"] = st.get("timestamp")
    return devices


@app.get("/api/v1/unified/{system}")
def get_unified_environment(system: str) -> dict[str, Any]:
    """Return all 3 crops (Tomato, Capsicum, Gerbera) inside the same cultivation environment."""
    if system not in ("greenhouse", "open_field"):
        raise HTTPException(400, "system must be 'greenhouse' or 'open_field'")
    farms = load_farms()
    matching = [fid for fid, info in farms.items() if info["system"] == system]
    crops = {}
    for fid in matching:
        twin = get_twin(fid)
        crops[twin["crop"]] = twin
    return {
        "system": system,
        "display_name": "Unified Multi-Crop Polyhouse (Tomato + Capsicum + Gerbera)" if system == "greenhouse" else "Unified Multi-Crop Open-Field Plot (Tomato + Capsicum + Gerbera)",
        "crops": crops,
        "shared_hardware": next(iter(crops.values()))["hardware_devices"] if crops else [],
    }


@app.post("/api/v1/telemetry")
def ingest_telemetry(e: Telemetry) -> dict[str, Any]:
    try:
        state, applied = get_store().ingest(e)
        return {"applied": applied, "field_id": state["field_id"], "timestamp": state["timestamp"], "alert_count": len(state["alerts"])}
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/simulator/step")
def simulator_step(req: SimulatorStepRequest) -> dict[str, Any]:
    try:
        pkt = generate_telemetry_packet(req.field_id, scenario=req.scenario, hour_override=req.hour_override)
        state, applied = get_store().ingest(pkt)
        return {"applied": applied, "field_id": req.field_id, "scenario": req.scenario, "event_id": state["event_id"], "alerts": len(state["alerts"])}
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/simulator/seed-all")
def simulator_seed_all(scenario: str = "normal") -> dict[str, Any]:
    farms = load_farms()
    store = get_store()
    results = []
    for fid in farms:
        pkt = generate_telemetry_packet(fid, scenario=scenario)
        st, applied = store.ingest(pkt)
        results.append({"field_id": fid, "crop": st["crop"], "system": st["system"], "applied": applied})
    return {"seeded": len(results), "scenario": scenario, "fields": results}


@app.post("/api/v1/analytics/soil-feasibility")
def soil_feasibility(req: FeasibilityRequest) -> dict[str, Any]:
    try:
        return analyze_soil_and_environment(**req.model_dump())
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/analytics/compare-systems")
def compare_systems(req: CompareRequest) -> dict[str, Any]:
    try:
        return compare_greenhouse_vs_open_field(**req.model_dump())
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/fertigation/solve")
def fertigation_solve(req: FertigationRequest) -> dict[str, Any]:
    try:
        return solve_fertigation_plan(**req.model_dump())
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/yield/predict")
def yield_predict(req: YieldRequest) -> dict[str, Any]:
    try:
        return predict_yield(**req.model_dump())
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/yield/optimize")
def yield_optimize(req: YieldRequest) -> dict[str, Any]:
    try:
        d = req.model_dump()
        area = d.pop("area_m2")
        crop = d.pop("crop")
        system = d.pop("system")
        return optimize_production_conditions(crop, system, d, area_m2=area)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.post("/api/v1/disease/risk")
def disease_risk(req: DiseaseRiskRequest) -> dict[str, Any]:
    return predict_environmental_risk(**req.model_dump())


@app.post("/api/v1/disease/analyze-image")
async def disease_analyze_image(
    file: UploadFile = File(...),
    crop: str = Form("tomato"),
    system: str = Form("greenhouse"),
    air_temp_c: float = Form(24.0),
    rh_pct: float = Form(82.0),
    leaf_wet_hours: float = Form(6.0),
    spore_count_m3: float = Form(180.0),
) -> dict[str, Any]:
    raw = await file.read()
    return analyze_crop_image(
        raw,
        crop=crop,
        system=system,
        air_temp_c=air_temp_c,
        rh_pct=rh_pct,
        leaf_wet_hours=leaf_wet_hours,
        spore_count_m3=spore_count_m3,
    )


@app.get("/api/v1/spore-cam/sample/{field_id}")
def spore_cam_sample(
    field_id: str,
    scenario: str = Query("normal"),
    analyze: bool = Query(False),
):
    farms = load_farms()
    if field_id not in farms:
        raise HTTPException(404, f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    img_bytes = generate_spore_cam_image(scenario=scenario, crop=farm["crop"])
    if analyze:
        st = get_store().get(field_id) or {}
        spore = st.get("last_spore_cam") or {}
        return analyze_crop_image(
            img_bytes,
            crop=farm["crop"],
            system=farm["system"],
            air_temp_c=st.get("air_temp_c", 24.0),
            rh_pct=st.get("rh_pct", 80.0),
            leaf_wet_hours=9.0 if scenario in ("monsoon_blight", "spore_outbreak") else 2.0,
            spore_count_m3=spore.get("spore_count_m3", 650.0 if scenario in ("monsoon_blight", "spore_outbreak") else 80.0),
        )
    return Response(content=img_bytes, media_type="image/png")


@app.get("/api/v1/gis/heatmaps/{field_id}")
def gis_heatmaps(field_id: str) -> dict[str, Any]:
    try:
        st = get_store().get(field_id)
        return build_field_heatmaps(field_id, st)
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@app.get("/api/v1/gis/kml/{field_id}")
def gis_kml(field_id: str) -> Response:
    try:
        kml = export_google_earth_kml(field_id)
        return Response(
            content=kml,
            media_type="application/vnd.google-earth.kml+xml",
            headers={"Content-Disposition": f'attachment; filename="{field_id}.kml"'},
        )
    except ValueError as exc:
        raise HTTPException(404, str(exc)) from exc


@app.post("/api/v1/approvals")
def create_approval(req: ApprovalRequest) -> dict[str, Any]:
    store = get_store()
    if not hasattr(store, "record_approval"):
        raise HTTPException(501, "Approval ledger requires SQL/LocalStore")
    return store.record_approval(**req.model_dump())


@app.get("/api/v1/approvals/{field_id}")
def get_approvals(field_id: str) -> list[dict[str, Any]]:
    store = get_store()
    if not hasattr(store, "list_approvals"):
        return []
    return store.list_approvals(field_id)


@app.get("/api/v1/overview")
def get_overview() -> dict[str, Any]:
    """Unified operational overview across both Greenhouse and Open-Field environments."""
    gh = get_unified_environment("greenhouse")
    of = get_unified_environment("open_field")
    gh_twins = list(gh["crops"].values())
    of_twins = list(of["crops"].values())
    all_twins = gh_twins + of_twins

    gh_area = sum(t["farm"]["area_m2"] for t in gh_twins)
    of_area = sum(t["farm"]["area_m2"] for t in of_twins)
    total_plants = sum(t["farm"].get("plant_count", 0) for t in all_twins)
    alerts = [
        {"field_id": t["field_id"], "farm_name": t["farm_name"], "crop": t["crop"], "system": t["system"], **a}
        for t in all_twins
        for a in (t.get("alerts") or [])
    ]

    return {
        "organization": "Maharashtra Integrated Horticulture Digital Twin",
        "total_area_m2": round(gh_area + of_area, 1),
        "greenhouse_area_m2": round(gh_area, 1),
        "open_field_area_m2": round(of_area, 1),
        "total_zones_and_plots": len(all_twins),
        "total_plants": total_plants,
        "active_alert_count": len(alerts),
        "priority_alerts": alerts[:8],
        "greenhouse": gh["crops"],
        "open_field": of["crops"],
        "provenance": "simulated_telemetry",
    }


@app.get("/api/v1/analytics/forecast/{field_id}")
def get_microclimate_forecast(field_id: str, horizon_hours: int = Query(24, ge=6, le=48)) -> dict[str, Any]:
    twin = get_twin(field_id)
    return forecast_microclimate(twin, horizon_hours=horizon_hours)


@app.get("/api/v1/analytics/anomalies/{field_id}")
def get_anomalies(field_id: str) -> dict[str, Any]:
    twin = get_twin(field_id)
    return detect_sensor_anomalies(twin)


@app.get("/api/v1/spore-cam/pathogens")
def list_pathogens() -> list[dict[str, Any]]:
    return get_pathogen_library()


@app.get("/api/v1/spore-cam/microscope/{field_id}")
def spore_cam_microscope(field_id: str, scenario: str = Query("normal")) -> dict[str, Any]:
    farms = load_farms()
    if field_id not in farms:
        raise HTTPException(404, f"Unknown field_id: {field_id}")
    farm = farms[field_id]
    _, meta = generate_spore_microscope_image(crop=farm["crop"], scenario=scenario)
    return {"field_id": field_id, "crop": farm["crop"], "system": farm["system"], **meta}


@app.post("/api/v1/assistant/ask")
def ask_agronomist(req: AssistantQueryRequest) -> dict[str, Any]:
    gh = get_unified_environment("greenhouse")["crops"]
    of = get_unified_environment("open_field")["crops"]
    return answer_agronomy_question(req.question, gh, of, req.field_id)


if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/")
    def serve_ui() -> FileResponse:
        return FileResponse(FRONTEND_DIST / "index.html")
