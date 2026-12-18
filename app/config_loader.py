"""Centralized configuration loader for crops, soils, fertilizers, cultivars, and farm zones."""
from __future__ import annotations

import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
CONFIG_DIR = ROOT / "config"


@lru_cache(maxsize=16)
def load_crop_config(crop: str, system: str) -> dict[str, Any]:
    path = CONFIG_DIR / "crops" / f"{crop}_{system}.json"
    if not path.exists():
        raise ValueError(f"Unsupported crop/system combination: {crop}/{system}")
    return json.loads(path.read_text(encoding="utf-8"))


def list_crop_configs() -> list[dict[str, Any]]:
    items = []
    for path in sorted((CONFIG_DIR / "crops").glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        items.append(data)
    return items


@lru_cache(maxsize=1)
def load_soils() -> dict[str, Any]:
    return json.loads((CONFIG_DIR / "soils.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def load_fertilizers() -> dict[str, Any]:
    return json.loads((CONFIG_DIR / "fertilizers.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def load_cultivars() -> dict[str, Any]:
    return json.loads((CONFIG_DIR / "cultivars.json").read_text(encoding="utf-8"))


def load_farms() -> dict[str, Any]:
    registry_path = Path(os.getenv("FARM_REGISTRY", str(CONFIG_DIR / "farms.json")))
    return json.loads(registry_path.read_text(encoding="utf-8"))
