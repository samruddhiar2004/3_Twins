"""Azure Digital Twins (ADT) projection and DTDL registration for unified multi-crop zones."""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]


def project_to_adt(state: dict[str, Any]) -> None:
    url = os.getenv("ADT_URL")
    if not url or not state:
        return
    from azure.digitaltwins.core import DigitalTwinsClient
    from azure.identity import DefaultAzureCredential

    client = DigitalTwinsClient(url, DefaultAzureCredential())
    twin_id = f"{state['crop']}-{state['system']}-{state['field_id']}"
    body: dict[str, Any] = {
        "$metadata": {"$model": "dtmi:adt:agri:CropZone;1"},
        "fieldId": state["field_id"],
        "crop": state["crop"],
        "system": state["system"],
        "cultivar": state["cultivar"],
        "timestamp": state["timestamp"],
        "stage": state["stage"],
        "dat": state["dat"],
        "airTempC": state["air_temp_c"],
        "rhPct": state["rh_pct"],
        "vpdKpa": state["vpd_kpa"],
        "alertCount": len(state["alerts"]),
        "approvalRequired": True,
        "ruleVersion": state["rule_version"],
    }
    if state.get("gdd") is not None:
        body["gdd"] = state["gdd"]
    if state.get("soil_vwc") is not None:
        body["soilVwc"] = state["soil_vwc"]
    if state.get("last_spore_cam"):
        body["sporeCountM3"] = state["last_spore_cam"]["spore_count_m3"]
    client.upsert_digital_twin(twin_id, body)


def register_dtdl_models() -> None:
    from azure.core.exceptions import ResourceNotFoundError
    from azure.digitaltwins.core import DigitalTwinsClient
    from azure.identity import DefaultAzureCredential

    client = DigitalTwinsClient(os.environ["ADT_URL"], DefaultAzureCredential())
    dtdl_dir = ROOT / "azure" / "dtdl"
    models = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(dtdl_dir.glob("*.json"))]
    for mdl in models:
        try:
            client.get_model(mdl["@id"])
        except ResourceNotFoundError:
            client.create_models([mdl])


if __name__ == "__main__":
    register_dtdl_models()
