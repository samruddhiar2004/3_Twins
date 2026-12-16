"""Unified live telemetry bridge for Capsicum, Tomato (Open Field & Greenhouse), and Gerbera digital twins.

Fetches real-time hourly weather, FAO-56 ETo, rainfall, and root-zone soil moisture (0-7 cm & 7-28 cm)
from the free Open-Meteo API for Baramati, Maharashtra (lat=18.15, lon=74.58).
Applies an empirical polyhouse microclimate offset for greenhouse twins, validates all payloads against
schemas/telemetry.schema.json and app/contract.py, computes daily GDD and disease risk metrics,
and streams them either to local FastAPI servers (ports 8000-8003) or Azure IoT Hub (--mode azure).
All agronomic outputs remain strictly review-only (approval_required=True).
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
import os
import sys
import time
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import jsonschema
import requests

ROOT = Path(__file__).resolve().parent
IST = ZoneInfo("Asia/Kolkata")
BARAMATI_LAT = 18.15
BARAMATI_LON = 74.58
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
ACRE_M2 = 4046.8564224


@dataclass(frozen=True)
class HourlySample:
    ts_ist: datetime
    temp_c: float
    rh_pct: float
    dew_point_c: float
    rain_mm: float
    radiation_w_m2: float
    eto_mm: float
    vwc_0_7: float
    vwc_7_28: float
    leaf_wet: bool


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def sat_vapor_pressure_kpa(temp_c: float) -> float:
    return 0.6108 * math.exp((17.27 * temp_c) / (temp_c + 237.3))


def calc_vpd_kpa(temp_c: float, rh_pct: float) -> float:
    return max(0.0, sat_vapor_pressure_kpa(temp_c) * (1.0 - rh_pct / 100.0))


def calc_gdd(tmin_c: float, tmax_c: float, base_c: float = 10.0, cap_c: float = 30.0) -> float:
    lo = min(tmin_c, cap_c)
    hi = min(tmax_c, cap_c)
    return round(max(0.0, (lo + hi) / 2.0 - base_c), 2)


def calc_fast_dsv(wet_mean_temp_c: float | None, leaf_wet_hours: float | None) -> int | None:
    if leaf_wet_hours is None:
        return None
    if leaf_wet_hours == 0:
        return 0
    if wet_mean_temp_c is None:
        return None
    t = math.floor(wet_mean_temp_c + 0.5)
    if 13 <= t <= 17:
        limits = [6, 15, 20, 24]
    elif 18 <= t <= 20 or 26 <= t <= 29:
        limits = [3, 8, 15, 22]
    elif 21 <= t <= 25:
        limits = [2, 5, 12, 20]
    else:
        return None
    return sum(leaf_wet_hours >= x + 1 for x in limits)


def load_contract_model(repo_dir: Path, unique_name: str):
    """Load app/contract.py Telemetry Pydantic class without polluting top-level `app` imports."""
    contract_path = repo_dir / "app" / "contract.py"
    spec = importlib.util.spec_from_file_location(unique_name, contract_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Could not load contract module: {contract_path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.Telemetry


def validate_payload(repo_dir: Path, unique_name: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Validate payload against both JSON Schema and Pydantic Telemetry contract."""
    schema = json.loads((repo_dir / "schemas" / "telemetry.schema.json").read_text(encoding="utf-8"))
    jsonschema.validate(instance=payload, schema=schema)
    telemetry_cls = load_contract_model(repo_dir, unique_name)
    validated = telemetry_cls.model_validate(payload)
    return validated.model_dump(mode="json")


def fetch_open_meteo(lat: float = BARAMATI_LAT, lon: float = BARAMATI_LON) -> dict[str, Any]:
    params = {
        "latitude": lat,
        "longitude": lon,
        "timezone": "Asia/Kolkata",
        "past_days": 2,
        "forecast_days": 1,
        "hourly": ",".join(
            [
                "temperature_2m",
                "relative_humidity_2m",
                "dew_point_2m",
                "rain",
                "shortwave_radiation",
                "et0_fao_evapotranspiration",
                "soil_moisture_0_to_7cm",
                "soil_moisture_7_to_28cm",
            ]
        ),
        "daily": ",".join(
            [
                "temperature_2m_min",
                "temperature_2m_max",
                "et0_fao_evapotranspiration",
                "precipitation_sum",
                "shortwave_radiation_sum",
            ]
        ),
    }
    resp = requests.get(OPEN_METEO_URL, params=params, timeout=20)
    resp.raise_for_status()
    return resp.json()


def parse_hourly_samples(om_data: dict[str, Any]) -> list[HourlySample]:
    h = om_data["hourly"]
    samples: list[HourlySample] = []
    times = h["time"]
    for i, t_str in enumerate(times):
        temp = h["temperature_2m"][i]
        rh = h["relative_humidity_2m"][i]
        if temp is None or rh is None:
            continue
        ts_ist = datetime.fromisoformat(t_str).replace(tzinfo=IST)
        dew = float(h["dew_point_2m"][i] if h["dew_point_2m"][i] is not None else temp - 5.0)
        rain = float(h["rain"][i] or 0.0)
        rad = float(h["shortwave_radiation"][i] or 0.0)
        eto = float(h["et0_fao_evapotranspiration"][i] or 0.0)
        sm1 = clamp(float(h["soil_moisture_0_to_7cm"][i] if h["soil_moisture_0_to_7cm"][i] is not None else 0.24), 0.0, 0.8)
        sm2 = clamp(float(h["soil_moisture_7_to_28cm"][i] if h["soil_moisture_7_to_28cm"][i] is not None else 0.26), 0.0, 0.8)
        leaf_wet = (rain > 0.1) or (rh >= 90.0) or ((temp - dew) <= 1.2)
        samples.append(
            HourlySample(
                ts_ist=ts_ist,
                temp_c=round(float(temp), 2),
                rh_pct=round(clamp(float(rh), 0.0, 100.0), 2),
                dew_point_c=round(dew, 2),
                rain_mm=round(max(0.0, rain), 3),
                radiation_w_m2=round(clamp(rad, 0.0, 1600.0), 2),
                eto_mm=round(max(0.0, eto), 3),
                vwc_0_7=round(sm1, 4),
                vwc_7_28=round(sm2, 4),
                leaf_wet=leaf_wet,
            )
        )
    return samples


def apply_polyhouse_offset(sample: HourlySample) -> HourlySample:
    """Apply empirical naturally ventilated polyhouse microclimate offsets to ambient weather."""
    is_day = sample.radiation_w_m2 > 20.0
    temp_offset = (1.8 + min(2.2, 0.003 * sample.radiation_w_m2)) if is_day else 1.2
    temp_gh = clamp(sample.temp_c + temp_offset, -10.0, 65.0)

    # Shade screen / UV film attenuates incoming shortwave radiation (~65% transmission).
    rad_gh = round(sample.radiation_w_m2 * 0.65, 2)

    # Psychrometric RH adjustment: vapour pressure rises slightly from enclosed canopy transpiration.
    ea_amb = sat_vapor_pressure_kpa(sample.temp_c) * (sample.rh_pct / 100.0)
    transp_boost_kpa = 0.12 if is_day else 0.05
    rh_gh = clamp(100.0 * (ea_amb + transp_boost_kpa) / sat_vapor_pressure_kpa(temp_gh), 25.0, 98.0)

    # Inside polyhouse, roof blocks rain; leaf wetness comes from high humidity / condensation proxy.
    leaf_wet_gh = (rh_gh >= 88.0) or ((temp_gh - sample.dew_point_c) <= 1.5)

    # Drip-controlled polyhouse beds maintain slightly more stable root-zone moisture than unirrigated soil.
    vwc15_gh = round(clamp(max(sample.vwc_0_7, 0.23), 0.0, 0.8), 4)
    vwc30_gh = round(clamp(max(sample.vwc_7_28, 0.25), 0.0, 0.8), 4)

    return HourlySample(
        ts_ist=sample.ts_ist,
        temp_c=round(temp_gh, 2),
        rh_pct=round(rh_gh, 2),
        dew_point_c=sample.dew_point_c,
        rain_mm=0.0,
        radiation_w_m2=rad_gh,
        eto_mm=0.0,
        vwc_0_7=vwc15_gh,
        vwc_7_28=vwc30_gh,
        leaf_wet=leaf_wet_gh,
    )


def summarize_completed_day(
    samples: list[HourlySample],
    target_day: date,
    om_daily: dict[str, Any],
    is_greenhouse: bool,
) -> dict[str, Any]:
    """Aggregate 24 hourly IST slots for `target_day` matching `examples/aggregate.py`."""
    slots = {s.ts_ist.hour: s for s in samples if s.ts_ist.date() == target_day}
    if not slots:
        raise RuntimeError(f"No Open-Meteo hourly samples found for completed IST day {target_day}")

    ordered = [slots[h] for h in sorted(slots)]
    full = len(slots) == 24
    wet_temps = [s.temp_c for s in ordered if s.leaf_wet]

    lb_streak = lb_best = 0
    bot_streak = bot_best = 0
    for hr in range(24):
        s = slots.get(hr)
        if s and 16.0 <= s.temp_c <= 26.0 and s.rh_pct >= 90.0 and s.leaf_wet:
            lb_streak += 1
        else:
            lb_streak = 0
        lb_best = max(lb_best, lb_streak)

        if s and 15.0 <= s.temp_c <= 25.0 and s.rh_pct >= 85.0 and s.leaf_wet:
            bot_streak += 1
        else:
            bot_streak = 0
        bot_best = max(bot_best, bot_streak)

    daylight = [s for s in ordered if s.radiation_w_m2 > 20.0]
    vpds = [calc_vpd_kpa(s.temp_c, s.rh_pct) for s in daylight]

    tmin_c = round(min(s.temp_c for s in ordered), 2)
    tmax_c = round(max(s.temp_c for s in ordered), 2)

    # Match Open-Meteo daily ETo & precipitation for target_day when available.
    eto_mm = None
    eff_rain_mm = 0.0
    daily_times = om_daily.get("time", [])
    day_str = target_day.isoformat()
    if day_str in daily_times:
        idx = daily_times.index(day_str)
        raw_eto = om_daily.get("et0_fao_evapotranspiration", [None])[idx]
        raw_rain = om_daily.get("precipitation_sum", [0.0])[idx]
        if not is_greenhouse:
            eto_mm = round(float(raw_eto if raw_eto is not None else sum(s.eto_mm for s in ordered)), 2)
            eff_rain_mm = round(float(raw_rain or 0.0) * 0.8, 2)
    elif not is_greenhouse:
        eto_mm = round(sum(s.eto_mm for s in ordered), 2)
        eff_rain_mm = round(sum(s.rain_mm for s in ordered) * 0.8, 2)

    leaf_wet_hours = len(wet_temps) if full else None
    wet_mean_temp_c = round(sum(wet_temps) / len(wet_temps), 2) if (wet_temps and full) else None
    dsv = calc_fast_dsv(wet_mean_temp_c, leaf_wet_hours)

    return {
        "day": day_str,
        "tmin_c": tmin_c,
        "tmax_c": tmax_c,
        "coverage_pct": round(100.0 * len(slots) / 24.0, 2),
        "eto_mm": eto_mm,
        "effective_rain_mm": 0.0 if is_greenhouse else eff_rain_mm,
        "leaf_wet_hours": leaf_wet_hours,
        "wet_mean_temp_c": wet_mean_temp_c,
        "late_blight_consecutive_hours": lb_best if full else None,
        "botrytis_conducive_hours": bot_best if full else None,
        "rh85_hours": sum(1 for s in ordered if s.rh_pct >= 85.0) if full else None,
        "radiation_mj_m2": round(sum(s.radiation_w_m2 for s in ordered) * 0.0036, 3) if full else None,
        "mean_day_vpd_kpa": round(sum(vpds) / len(vpds), 3) if (vpds and full) else None,
        "gdd_daily": calc_gdd(tmin_c, tmax_c),
        "fast_dsv_day": dsv,
    }


def build_all_payloads(om_data: dict[str, Any], now_utc: datetime | None = None) -> dict[str, Any]:
    now_utc = now_utc or datetime.now(timezone.utc)
    now_ist = now_utc.astimezone(IST)
    today_ist = now_ist.date()
    yesterday_ist = today_ist - timedelta(days=1)

    amb_samples = parse_hourly_samples(om_data)
    if not amb_samples:
        raise RuntimeError("Open-Meteo returned zero valid hourly samples")

    gh_samples = [apply_polyhouse_offset(s) for s in amb_samples]

    # Latest sample at or before current IST hour
    past_amb = [s for s in amb_samples if s.ts_ist <= now_ist]
    cur_amb = past_amb[-1] if past_amb else amb_samples[0]
    past_gh = [s for s in gh_samples if s.ts_ist <= now_ist]
    cur_gh = past_gh[-1] if past_gh else gh_samples[0]

    om_daily = om_data.get("daily", {})
    amb_day = summarize_completed_day(amb_samples, yesterday_ist, om_daily, is_greenhouse=False)
    gh_day = summarize_completed_day(gh_samples, yesterday_ist, om_daily, is_greenhouse=True)

    # Event timestamp must be tz-aware and <= now_utc + 5m; use now_utc for real-time ingest freshness.
    ts_iso = now_utc.isoformat()

    # 1. Tomato Open Field
    tomof_farm = json.loads((ROOT / "Tomato_Open_Field" / "config" / "farms.json").read_text(encoding="utf-8"))
    tomof_fid, tomof_meta = next(iter(tomof_farm.items()))
    tomof_raw = {
        "schema_version": "1.0",
        "event_id": f"om-{uuid.uuid4().hex[:16]}",
        "device_id": tomof_meta["devices"][0],
        "field_id": tomof_fid,
        "system": "open_field",
        "timestamp": ts_iso,
        "air_temp_c": cur_amb.temp_c,
        "rh_pct": cur_amb.rh_pct,
        "soil_vwc_15": cur_amb.vwc_0_7,
        "soil_vwc_30": cur_amb.vwc_7_28,
        "leaf_wet": cur_amb.leaf_wet,
        "daily": {
            "day": amb_day["day"],
            "tmin_c": amb_day["tmin_c"],
            "tmax_c": amb_day["tmax_c"],
            "coverage_pct": amb_day["coverage_pct"],
            "eto_mm": amb_day["eto_mm"],
            "effective_rain_mm": amb_day["effective_rain_mm"],
            "leaf_wet_hours": amb_day["leaf_wet_hours"],
            "wet_mean_temp_c": amb_day["wet_mean_temp_c"],
            "late_blight_consecutive_hours": amb_day["late_blight_consecutive_hours"],
            "rh85_hours": amb_day["rh85_hours"],
            "radiation_mj_m2": amb_day["radiation_mj_m2"],
            "mean_day_vpd_kpa": amb_day["mean_day_vpd_kpa"],
        },
    }
    tomof_payload = validate_payload(ROOT / "Tomato_Open_Field", "tomof_contract", tomof_raw)

    # 2. Tomato Greenhouse
    tomgh_farm = json.loads((ROOT / "Tomato_Greenhouse" / "config" / "farms.json").read_text(encoding="utf-8"))
    tomgh_fid, tomgh_meta = next(iter(tomgh_farm.items()))
    tomgh_raw = {
        "schema_version": "1.0",
        "event_id": f"om-{uuid.uuid4().hex[:16]}",
        "device_id": tomgh_meta["devices"][0],
        "field_id": tomgh_fid,
        "system": "greenhouse",
        "timestamp": ts_iso,
        "air_temp_c": cur_gh.temp_c,
        "rh_pct": cur_gh.rh_pct,
        "soil_vwc_15": cur_gh.vwc_0_7,
        "soil_vwc_30": cur_gh.vwc_7_28,
        "leaf_wet": cur_gh.leaf_wet,
        "daily": {
            "day": gh_day["day"],
            "tmin_c": gh_day["tmin_c"],
            "tmax_c": gh_day["tmax_c"],
            "coverage_pct": gh_day["coverage_pct"],
            "eto_mm": None,
            "effective_rain_mm": 0.0,
            "leaf_wet_hours": gh_day["leaf_wet_hours"],
            "wet_mean_temp_c": gh_day["wet_mean_temp_c"],
            "late_blight_consecutive_hours": gh_day["late_blight_consecutive_hours"],
            "rh85_hours": gh_day["rh85_hours"],
            "radiation_mj_m2": gh_day["radiation_mj_m2"],
            "mean_day_vpd_kpa": gh_day["mean_day_vpd_kpa"],
        },
    }
    tomgh_payload = validate_payload(ROOT / "Tomato_Greenhouse", "tomgh_contract", tomgh_raw)

    # 3. Gerbera Greenhouse (strictly forbids eto_mm, effective_rain_mm, late_blight_consecutive_hours)
    gergh_farm = json.loads((ROOT / "Gerbera_Greenhouse" / "config" / "farms.json").read_text(encoding="utf-8"))
    gergh_fid, gergh_meta = next(iter(gergh_farm.items()))
    gergh_raw = {
        "schema_version": "1.0",
        "crop": "gerbera",
        "system": "greenhouse",
        "event_id": f"om-{uuid.uuid4().hex[:16]}",
        "device_id": gergh_meta["devices"][0],
        "field_id": gergh_fid,
        "timestamp": ts_iso,
        "air_temp_c": cur_gh.temp_c,
        "rh_pct": cur_gh.rh_pct,
        "soil_vwc_15": cur_gh.vwc_0_7,
        "soil_vwc_30": cur_gh.vwc_7_28,
        "leaf_wet": cur_gh.leaf_wet,
        "crown_wet": False,
        "daily": {
            "day": gh_day["day"],
            "tmin_c": gh_day["tmin_c"],
            "tmax_c": gh_day["tmax_c"],
            "coverage_pct": gh_day["coverage_pct"],
            "leaf_wet_hours": gh_day["leaf_wet_hours"],
            "wet_mean_temp_c": gh_day["wet_mean_temp_c"],
            "rh85_hours": gh_day["rh85_hours"],
            "botrytis_conducive_hours": gh_day["botrytis_conducive_hours"],
            "radiation_mj_m2": gh_day["radiation_mj_m2"],
            "mean_day_vpd_kpa": gh_day["mean_day_vpd_kpa"],
        },
    }
    gergh_payload = validate_payload(ROOT / "Gerbera_Greenhouse", "gergh_contract", gergh_raw)

    # 4. Capsicum Open-Field & Greenhouse (/v1/twin/evaluate)
    cap_of_cfg = json.loads((ROOT / "capsicum_twin" / "config" / "open_field.json").read_text(encoding="utf-8"))
    cap_gh_cfg = json.loads((ROOT / "capsicum_twin" / "config" / "greenhouse.json").read_text(encoding="utf-8"))
    cap_of_dat = max(0, (today_ist - date.fromisoformat(cap_of_cfg["transplant_date"])).days)
    cap_gh_dat = max(0, (today_ist - date.fromisoformat(cap_gh_cfg["transplant_date"])).days)

    cap_of_payload = {
        "mode": "open_field",
        "dat": cap_of_dat,
        "media": "soil",
        "area_m2": ACRE_M2,
        "temp_c": cur_amb.temp_c,
        "rh_pct": cur_amb.rh_pct,
        "tmin_c": amb_day["tmin_c"],
        "tmax_c": amb_day["tmax_c"],
        "et0_mm": amb_day["eto_mm"],
        "effective_rain_forecast_mm": amb_day["effective_rain_mm"],
        "vwc": round((cur_amb.vwc_0_7 + cur_amb.vwc_7_28) / 2.0, 4),
        "fc": cap_of_cfg["soil"]["fc"],
        "wp": cap_of_cfg["soil"]["wp"],
        "approved_daily_max_mm": 8.0,
        "leaf_wet_hours_24h": amb_day["leaf_wet_hours"],
        "timestamp_utc": ts_iso,
        "live_plants": 15000,
        "remaining_fruit_per_plant": 20,
        "fruit_mass_g": 150,
        "marketable_fraction": 0.85,
        "harvested_marketable_kg": 0,
    }
    cap_gh_payload = {
        "mode": "greenhouse",
        "dat": cap_gh_dat,
        "media": "soil",
        "area_m2": ACRE_M2,
        "temp_c": cur_gh.temp_c,
        "rh_pct": cur_gh.rh_pct,
        "tmin_c": gh_day["tmin_c"],
        "tmax_c": gh_day["tmax_c"],
        # Keep greenhouse_et_mm=None so outdoor ET0 is never substituted per SOP.
        "greenhouse_et_mm": None,
        "vwc": round((cur_gh.vwc_0_7 + cur_gh.vwc_7_28) / 2.0, 4),
        "fc": cap_gh_cfg["soil"]["fc"],
        "wp": cap_gh_cfg["soil"]["wp"],
        "approved_daily_max_mm": 8.0,
        "leaf_wet_hours_24h": gh_day["leaf_wet_hours"],
        "timestamp_utc": ts_iso,
        "live_plants": 12000,
        "remaining_fruit_per_plant": 36,
        "fruit_mass_g": 180,
        "marketable_fraction": 0.85,
        "harvested_marketable_kg": 0,
    }

    return {
        "meta": {
            "location": "Baramati, Maharashtra",
            "lat": BARAMATI_LAT,
            "lon": BARAMATI_LON,
            "fetched_utc": ts_iso,
            "completed_day_ist": str(yesterday_ist),
            "ambient_summary": amb_day,
            "polyhouse_summary": gh_day,
            "ambient_hourly": amb_samples,
            "polyhouse_hourly": gh_samples,
        },
        "capsicum_open_field": cap_of_payload,
        "capsicum_greenhouse": cap_gh_payload,
        "tomato_open_field": tomof_payload,
        "tomato_greenhouse": tomgh_payload,
        "gerbera_greenhouse": gergh_payload,
    }


def stream_http(bundle: dict[str, Any], token: str, base_ports: dict[str, int]) -> dict[str, Any]:
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    results: dict[str, Any] = {}

    for key in ("capsicum_open_field", "capsicum_greenhouse"):
        url = f"http://127.0.0.1:{base_ports['capsicum']}/v1/twin/evaluate"
        r = requests.post(url, json=bundle[key], timeout=10)
        r.raise_for_status()
        results[key] = r.json()

    for key, port_key in (
        ("tomato_open_field", "tomato_open_field"),
        ("tomato_greenhouse", "tomato_greenhouse"),
        ("gerbera_greenhouse", "gerbera_greenhouse"),
    ):
        port = base_ports[port_key]
        payload = bundle[key]
        r = requests.post(f"http://127.0.0.1:{port}/v1/telemetry", json=payload, headers=headers, timeout=10)
        r.raise_for_status()
        twin_r = requests.get(f"http://127.0.0.1:{port}/v1/twins/{payload['field_id']}", headers=headers, timeout=10)
        twin_r.raise_for_status()
        results[key] = {"ingest": r.json(), "twin": twin_r.json()}

    return results


def stream_azure(bundle: dict[str, Any], dry_run: bool = False) -> dict[str, Any]:
    """Stream validated payloads to Azure IoT Hub via azure-iot-device (matches app/worker.py)."""
    conn_map = {
        "tomato_open_field": os.getenv("TOMOF_DEVICE_CONN", ""),
        "tomato_greenhouse": os.getenv("TOMGH_DEVICE_CONN", ""),
        "gerbera_greenhouse": os.getenv("GERGH_DEVICE_CONN", ""),
    }
    if os.getenv("AZURE_DEVICE_CONNS_JSON"):
        conn_map.update(json.loads(os.environ["AZURE_DEVICE_CONNS_JSON"]))

    summary: dict[str, Any] = {}
    if dry_run:
        for key in ("tomato_open_field", "tomato_greenhouse", "gerbera_greenhouse"):
            payload = bundle[key]
            summary[key] = {
                "dry_run": True,
                "device_id": payload["device_id"],
                "field_id": payload["field_id"],
                "system": payload["system"],
                "content_type": "application/json",
                "content_encoding": "utf-8",
                "bytes": len(json.dumps(payload).encode("utf-8")),
                "connection_configured": bool(conn_map.get(key)),
            }
        return summary

    from azure.iot.device import IoTHubDeviceClient, Message

    for key in ("tomato_open_field", "tomato_greenhouse", "gerbera_greenhouse"):
        conn_str = conn_map.get(key)
        if not conn_str:
            raise RuntimeError(f"Missing Azure IoT Hub device connection string for {key}")
        payload = bundle[key]
        client = IoTHubDeviceClient.create_from_connection_string(conn_str)
        try:
            client.connect()
            msg = Message(json.dumps(payload))
            msg.content_type = "application/json"
            msg.content_encoding = "utf-8"
            client.send_message(msg)
            summary[key] = {"sent": True, "device_id": payload["device_id"], "event_id": payload["event_id"]}
        finally:
            client.shutdown()
    return summary


def generate_comparison_plot(bundle: dict[str, Any], out_path: Path) -> Path:
    """Plot Open-Field vs Polyhouse microclimate, VPD, and root-zone VWC for Baramati."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    amb: list[HourlySample] = bundle["meta"]["ambient_hourly"][-48:]
    gh: list[HourlySample] = bundle["meta"]["polyhouse_hourly"][-48:]
    hours = [s.ts_ist.strftime("%d %H:%M") for s in amb]
    x = list(range(len(amb)))

    fig, axes = plt.subplots(3, 1, figsize=(12, 9), sharex=True)
    fig.suptitle("Baramati (18.15N, 74.58E) — Open-Field vs Empirical Polyhouse Telemetry", fontsize=13, fontweight="bold")

    axes[0].plot(x, [s.temp_c for s in amb], label="Open-Field Air Temp (°C)", color="#1f77b4", linewidth=1.8)
    axes[0].plot(x, [s.temp_c for s in gh], label="Polyhouse Air Temp (°C)", color="#d62728", linestyle="--", linewidth=1.8)
    axes[0].axhline(32.0, color="#ff7f0e", linestyle=":", linewidth=1.1, label="Heat Review (32°C)")
    axes[0].set_ylabel("Temp (°C)")
    axes[0].legend(loc="upper right", fontsize=8)
    axes[0].grid(alpha=0.3)

    axes[1].plot(x, [calc_vpd_kpa(s.temp_c, s.rh_pct) for s in amb], label="Open-Field VPD (kPa)", color="#2ca02c", linewidth=1.8)
    axes[1].plot(x, [calc_vpd_kpa(s.temp_c, s.rh_pct) for s in gh], label="Polyhouse VPD (kPa)", color="#9467bd", linestyle="--", linewidth=1.8)
    axes[1].axhspan(0.5, 1.3, color="#2ca02c", alpha=0.08, label="Target VPD Band (0.5-1.3 kPa)")
    axes[1].set_ylabel("VPD (kPa)")
    axes[1].legend(loc="upper right", fontsize=8)
    axes[1].grid(alpha=0.3)

    axes[2].plot(x, [s.vwc_0_7 for s in amb], label="Open-Field VWC 0-7cm (m3/m3)", color="#8c564b", linewidth=1.6)
    axes[2].plot(x, [s.vwc_7_28 for s in amb], label="Open-Field VWC 7-28cm (m3/m3)", color="#17becf", linewidth=1.6)
    axes[2].plot(x, [s.vwc_0_7 for s in gh], label="Polyhouse Drip VWC Proxy (m3/m3)", color="#e377c2", linestyle="--", linewidth=1.6)
    axes[2].set_ylabel("VWC (m3/m3)")
    axes[2].set_xlabel("IST Time (Last 48 Hours)")
    axes[2].legend(loc="upper right", fontsize=8)
    axes[2].grid(alpha=0.3)

    step = max(1, len(x) // 12)
    axes[2].set_xticks(x[::step])
    axes[2].set_xticklabels([hours[i] for i in x[::step]], rotation=30, ha="right", fontsize=8)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig.tight_layout()
    fig.savefig(out_path, dpi=140)
    plt.close(fig)
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Live Open-Meteo virtual sensor bridge for crop digital twins")
    parser.add_argument("--mode", choices=("http", "azure"), default="http")
    parser.add_argument("--once", action="store_true", help="Run a single fetch-validate-stream cycle and exit")
    parser.add_argument("--interval", type=int, default=900, help="Polling interval in seconds when looping")
    parser.add_argument("--dry-run", action="store_true", help="Validate payloads without sending to Azure IoT Hub")
    parser.add_argument("--plot", action="store_true", help="Generate Open-Field vs Polyhouse telemetry chart")
    parser.add_argument("--lat", type=float, default=BARAMATI_LAT)
    parser.add_argument("--lon", type=float, default=BARAMATI_LON)
    args = parser.parse_args()

    token = os.getenv("API_TOKEN", "local-twin-dev-token")
    ports = {
        "capsicum": int(os.getenv("CAPSICUM_PORT", "8000")),
        "tomato_open_field": int(os.getenv("TOMOF_PORT", "8001")),
        "tomato_greenhouse": int(os.getenv("TOMGH_PORT", "8002")),
        "gerbera_greenhouse": int(os.getenv("GERGH_PORT", "8003")),
    }

    while True:
        om_data = fetch_open_meteo(lat=args.lat, lon=args.lon)
        bundle = build_all_payloads(om_data)
        amb_sum = bundle["meta"]["ambient_summary"]
        gh_sum = bundle["meta"]["polyhouse_summary"]

        print(
            f"[Open-Meteo Baramati] completed_day={amb_sum['day']} | "
            f"Ambient GDD={amb_sum['gdd_daily']} DSV={amb_sum['fast_dsv_day']} ETo={amb_sum['eto_mm']}mm | "
            f"Polyhouse GDD={gh_sum['gdd_daily']} Botrytis_hrs={gh_sum['botrytis_conducive_hours']}",
            flush=True,
        )

        if args.plot:
            plot_file = generate_comparison_plot(bundle, ROOT / "outputs" / "baramati_microclimate_comparison.png")
            print(f"[Plot] Saved {plot_file}", flush=True)

        if args.mode == "http":
            res = stream_http(bundle, token=token, base_ports=ports)
            for name, out in res.items():
                if "twin" in out:
                    tw = out["twin"]
                    print(
                        f"  -> {name}: field={tw['field_id']} dat={tw['dat']} stage={tw['stage']} "
                        f"temp={tw['air_temp_c']}C rh={tw['rh_pct']}% vpd={tw['vpd_kpa']}kPa "
                        f"alerts={len(tw['alerts'])} approval_required={tw['approval_required']}",
                        flush=True,
                    )
                else:
                    print(
                        f"  -> {name}: dat={out['dat']} stage={out['stage']} "
                        f"vpd={out['vpd_kpa']:.3f}kPa etc={out['etc_mm']}mm "
                        f"irrig_l={out['irrigation_candidate_l']} approval_required={out['approval_required']}",
                        flush=True,
                    )
        else:
            res = stream_azure(bundle, dry_run=args.dry_run)
            print("  -> Azure IoT Hub summary:", json.dumps(res, indent=2), flush=True)

        if args.once:
            break
        time.sleep(args.interval)


if __name__ == "__main__":
    main()
