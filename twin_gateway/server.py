"""Unified Twin Gateway (Port 8080) aggregating ports 8000-8003, Open-Meteo, Climate, Fertigation, and AI/ML."""
from __future__ import annotations

import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from live_virtual_feed import (  # noqa: E402
    BARAMATI_LAT,
    BARAMATI_LON,
    apply_polyhouse_offset,
    build_all_payloads,
    calc_vpd_kpa,
    fetch_open_meteo,
    stream_http,
)
from twin_gateway.knowledge import (  # noqa: E402
    HOTSPOT_TECHNIQUES,
    build_fertigation_overview,
    compute_climate_maintenance,
)
from twin_gateway.ml_service import TwinMLSuite  # noqa: E402

app = FastAPI(title="Baramati Multi-Crop 3D Digital Twin Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

ML_SUITE = TwinMLSuite()
_CACHE: dict[str, Any] = {"ts": 0.0, "state": None}


class SimInput(BaseModel):
    amb_temp_c: float = 30.0
    amb_rh_pct: float = 45.0
    solar_w_m2: float = 650.0
    gh_temp_offset_c: float = 3.2
    gh_rh_offset_pct: float = 8.0
    soil_vwc_15: float = 0.24
    soil_vwc_30: float = 0.27
    dat: int = 75


def _fetch_live_campus_state(force_refresh: bool = False) -> dict[str, Any]:
    now_mono = time.monotonic()
    if not force_refresh and _CACHE["state"] is not None and (now_mono - _CACHE["ts"]) < 300:
        return _CACHE["state"]

    token = os.getenv("API_TOKEN", "local-twin-dev-token")
    ports = {
        "capsicum": int(os.getenv("CAPSICUM_PORT", "8000")),
        "tomato_open_field": int(os.getenv("TOMOF_PORT", "8001")),
        "tomato_greenhouse": int(os.getenv("TOMGH_PORT", "8002")),
        "gerbera_greenhouse": int(os.getenv("GERGH_PORT", "8003")),
    }

    om_data = fetch_open_meteo(BARAMATI_LAT, BARAMATI_LON)
    bundle = build_all_payloads(om_data)
    amb_hourly = bundle["meta"]["ambient_hourly"]
    gh_hourly = bundle["meta"]["polyhouse_hourly"]
    cur_amb = amb_hourly[-1]
    cur_gh = gh_hourly[-1]
    amb_sum = bundle["meta"]["ambient_summary"]
    gh_sum = bundle["meta"]["polyhouse_summary"]

    twins_status: dict[str, Any] = {}
    try:
        streamed = stream_http(bundle, token=token, base_ports=ports)
        for k, v in streamed.items():
            twins_status[k] = v.get("twin", v)
    except Exception as exc:
        twins_status["gateway_note"] = f"Live twin HTTP proxy fallback ({exc})"

    gh_vpd = calc_vpd_kpa(cur_gh.temp_c, cur_gh.rh_pct)
    amb_vpd = calc_vpd_kpa(cur_amb.temp_c, cur_amb.rh_pct)

    climate = compute_climate_maintenance(
        amb_temp_c=cur_amb.temp_c,
        amb_rh_pct=cur_amb.rh_pct,
        gh_temp_c=cur_gh.temp_c,
        gh_rh_pct=cur_gh.rh_pct,
        gh_vpd_kpa=gh_vpd,
        solar_w_m2=cur_amb.radiation_w_m2,
    )

    ml_out = ML_SUITE.predict_all(
        gh_temp_c=cur_gh.temp_c,
        gh_rh_pct=cur_gh.rh_pct,
        gh_vpd_kpa=gh_vpd,
        gh_wet_hours=float(gh_sum["leaf_wet_hours"] or 0.0),
        gh_wet_mean_temp=float(gh_sum["wet_mean_temp_c"] or cur_gh.temp_c),
        amb_temp_c=cur_amb.temp_c,
        amb_rh_pct=cur_amb.rh_pct,
        amb_vpd_kpa=amb_vpd,
        amb_wet_hours=float(amb_sum["leaf_wet_hours"] or 0.0),
        amb_wet_mean_temp=float(amb_sum["wet_mean_temp_c"] or cur_amb.temp_c),
        dat=75,
        gh_vwc=round((cur_gh.vwc_0_7 + cur_gh.vwc_7_28) / 2.0, 4),
        of_vwc=round((cur_amb.vwc_0_7 + cur_amb.vwc_7_28) / 2.0, 4),
    )

    state = {
        "location": {"name": "Baramati, Maharashtra", "lat": BARAMATI_LAT, "lon": BARAMATI_LON},
        "updated_utc": datetime.now(timezone.utc).isoformat(),
        "dat": 75,
        "approval_required": True,
        "climate": climate,
        "aws_open_field": {
            "air_temp_c": cur_amb.temp_c,
            "rh_pct": cur_amb.rh_pct,
            "vpd_kpa": round(amb_vpd, 3),
            "solar_w_m2": cur_amb.radiation_w_m2,
            "rain_mm": cur_amb.rain_mm,
            "soil_vwc_15": cur_amb.vwc_0_7,
            "soil_vwc_30": cur_amb.vwc_7_28,
            "completed_day": amb_sum,
        },
        "polyhouse_daily": gh_sum,
        "fertigation": build_fertigation_overview(dat=75),
        "ml": ml_out,
        "forecast_48h": ML_SUITE.forecast_curve(amb_hourly, gh_hourly),
        "twins": twins_status,
        "hotspots": HOTSPOT_TECHNIQUES,
    }
    _CACHE["ts"] = now_mono
    _CACHE["state"] = state
    return state


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "twin_gateway", "approval_required": True}


@app.get("/api/campus/state")
def campus_state(refresh: bool = False) -> dict[str, Any]:
    try:
        return _fetch_live_campus_state(force_refresh=refresh)
    except Exception as exc:
        raise HTTPException(502, f"Unable to assemble campus state: {exc}") from exc


@app.post("/api/campus/simulate")
def simulate_what_if(inp: SimInput) -> dict[str, Any]:
    gh_temp = max(-10.0, min(65.0, inp.amb_temp_c + inp.gh_temp_offset_c))
    gh_rh = max(10.0, min(100.0, inp.amb_rh_pct + inp.gh_rh_offset_pct))
    amb_vpd = calc_vpd_kpa(inp.amb_temp_c, inp.amb_rh_pct)
    gh_vpd = calc_vpd_kpa(gh_temp, gh_rh)

    climate = compute_climate_maintenance(
        amb_temp_c=inp.amb_temp_c,
        amb_rh_pct=inp.amb_rh_pct,
        gh_temp_c=gh_temp,
        gh_rh_pct=gh_rh,
        gh_vpd_kpa=gh_vpd,
        solar_w_m2=inp.solar_w_m2,
    )
    wet_h = max(0.0, min(24.0, (gh_rh - 65.0) * 0.45))
    ml_out = ML_SUITE.predict_all(
        gh_temp_c=gh_temp,
        gh_rh_pct=gh_rh,
        gh_vpd_kpa=gh_vpd,
        gh_wet_hours=wet_h,
        gh_wet_mean_temp=gh_temp - 1.5,
        amb_temp_c=inp.amb_temp_c,
        amb_rh_pct=inp.amb_rh_pct,
        amb_vpd_kpa=amb_vpd,
        amb_wet_hours=max(0.0, (inp.amb_rh_pct - 65.0) * 0.4),
        amb_wet_mean_temp=inp.amb_temp_c - 1.5,
        dat=inp.dat,
        gh_vwc=(inp.soil_vwc_15 + inp.soil_vwc_30) / 2.0,
        of_vwc=(inp.soil_vwc_15 + inp.soil_vwc_30) / 2.0,
    )
    return {
        "simulation_preview": True,
        "approval_required": True,
        "climate": climate,
        "ml": ml_out,
        "soil_vwc_mean": round((inp.soil_vwc_15 + inp.soil_vwc_30) / 2.0, 4),
    }


@app.get("/api/maps/grid")
def map_grid() -> dict[str, Any]:
    return json.loads((ROOT / "capsicum_twin" / "assets" / "maps" / "grid.json").read_text(encoding="utf-8"))


WEB_DIST = ROOT / "web_twin" / "dist"
if WEB_DIST.exists():
    if (WEB_DIST / "assets").exists():
        app.mount("/assets", StaticFiles(directory=WEB_DIST / "assets"), name="web_assets")
    if (WEB_DIST / "models").exists():
        app.mount("/models", StaticFiles(directory=WEB_DIST / "models"), name="web_models")

    @app.get("/")
    def serve_web_twin():
        return FileResponse(WEB_DIST / "index.html")
