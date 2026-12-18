"""Persistent state, time-series telemetry history, and approval audit store (SQLite + Azure Blob)."""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .contract import Telemetry
from .engine import evaluate

ROOT = Path(__file__).resolve().parents[1]


class LocalStore:
    def _connect(self):
        return closing(sqlite3.connect(self.path, timeout=30))

    def __init__(self, db_path: str | None = None) -> None:
        self.path = db_path or os.getenv("SQLITE_PATH", str(ROOT / "data" / "agritwin.sqlite"))
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            with conn:
                conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS states (
                    field_id TEXT PRIMARY KEY,
                    crop TEXT NOT NULL,
                    system TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    body TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS events (
                    field_id TEXT NOT NULL,
                    event_id TEXT NOT NULL,
                    ts TEXT NOT NULL,
                    body TEXT NOT NULL,
                    PRIMARY KEY (field_id, event_id)
                );
                CREATE TABLE IF NOT EXISTS telemetry_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    field_id TEXT NOT NULL,
                    ts TEXT NOT NULL,
                    air_temp_c REAL,
                    rh_pct REAL,
                    vpd_kpa REAL,
                    soil_vwc REAL,
                    root_ec_ds_m REAL,
                    par_umol_m2_s REAL,
                    co2_ppm REAL,
                    spore_count_m3 REAL
                );
                CREATE INDEX IF NOT EXISTS ix_hist_field_ts ON telemetry_history(field_id, ts);
                CREATE TABLE IF NOT EXISTS approvals (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    field_id TEXT NOT NULL,
                    advisory_type TEXT NOT NULL,
                    decision TEXT NOT NULL,
                    approved_by TEXT NOT NULL,
                    notes TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )

    def get(self, field_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT body FROM states WHERE field_id = ?", (field_id,)).fetchone()
            return json.loads(row[0]) if row else None

    def get_history(self, field_id: str, limit: int = 72) -> list[dict[str, Any]]:
        with self._connect() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT ts, air_temp_c, rh_pct, vpd_kpa, soil_vwc, root_ec_ds_m, par_umol_m2_s, co2_ppm, spore_count_m3 "
                "FROM telemetry_history WHERE field_id = ? ORDER BY ts DESC LIMIT ?",
                (field_id, limit),
            ).fetchall()
            return [dict(r) for r in reversed(rows)]

    def record_approval(self, field_id: str, advisory_type: str, decision: str, approved_by: str, notes: str = "") -> dict[str, Any]:
        ts = datetime.now(timezone.utc).isoformat()
        with self._connect() as conn:
            with conn:
                conn.execute(
                    "INSERT INTO approvals(field_id, advisory_type, decision, approved_by, notes, created_at) VALUES (?,?,?,?,?,?)",
                    (field_id, advisory_type, decision, approved_by, notes, ts),
                )
        return {"field_id": field_id, "advisory_type": advisory_type, "decision": decision, "approved_by": approved_by, "created_at": ts}

    def list_approvals(self, field_id: str, limit: int = 20) -> list[dict[str, Any]]:
        with self._connect() as conn:
            conn.row_factory = sqlite3.Row
            rows = conn.execute(
                "SELECT field_id, advisory_type, decision, approved_by, notes, created_at FROM approvals WHERE field_id = ? ORDER BY id DESC LIMIT ?",
                (field_id, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    def ingest(self, e: Telemetry, now: datetime | None = None) -> tuple[dict[str, Any], bool]:
        with self._connect() as conn:
            with conn:
                conn.execute("BEGIN IMMEDIATE")
                row = conn.execute("SELECT body FROM states WHERE field_id = ?", (e.field_id,)).fetchone()
                old = json.loads(row[0]) if row else None
                prior = conn.execute("SELECT body FROM events WHERE field_id = ? AND event_id = ?", (e.field_id, e.event_id)).fetchone()
                body = e.model_dump_json()
                if prior:
                    if prior[0] != body:
                        raise ValueError("Duplicate event_id with conflicting payload")
                    return old, False

                new_state, applied = evaluate(e, old, now=now)
                conn.execute("INSERT INTO events VALUES (?,?,?,?)", (e.field_id, e.event_id, e.timestamp.isoformat(), body))
                if applied:
                    conn.execute(
                        "INSERT INTO states(field_id, crop, system, updated_at, body) VALUES (?,?,?,?,?) "
                        "ON CONFLICT(field_id) DO UPDATE SET updated_at=excluded.updated_at, body=excluded.body",
                        (e.field_id, e.crop, e.system, new_state["timestamp"], json.dumps(new_state)),
                    )
                    spore_cnt = e.spore_cam.spore_count_m3 if e.spore_cam else None
                    conn.execute(
                        "INSERT INTO telemetry_history(field_id, ts, air_temp_c, rh_pct, vpd_kpa, soil_vwc, root_ec_ds_m, par_umol_m2_s, co2_ppm, spore_count_m3) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?)",
                        (
                            e.field_id,
                            new_state["timestamp"],
                            new_state["air_temp_c"],
                            new_state["rh_pct"],
                            new_state["vpd_kpa"],
                            new_state["soil_vwc"],
                            new_state["root_ec_ds_m"],
                            new_state["par_umol_m2_s"],
                            new_state["co2_ppm"],
                            spore_cnt,
                        ),
                    )
                return new_state, applied


class BlobStore:
    """Azure Blob Storage state & immutable raw event archive (optimistic ETag concurrency)."""

    def __init__(self) -> None:
        from azure.identity import DefaultAzureCredential
        from azure.storage.blob import BlobServiceClient

        self.container = BlobServiceClient(
            account_url=os.environ["BLOB_ACCOUNT_URL"],
            credential=DefaultAzureCredential(),
        ).get_container_client(os.environ.get("STATE_CONTAINER", "agritwin-state"))

    def get(self, field_id: str) -> dict[str, Any] | None:
        from azure.core.exceptions import ResourceNotFoundError

        try:
            return json.loads(self.container.get_blob_client(f"state/{field_id}.json").download_blob().readall())
        except ResourceNotFoundError:
            return None

    def get_history(self, field_id: str, limit: int = 72) -> list[dict[str, Any]]:
        st = self.get(field_id)
        if not st:
            return []
        return [
            {
                "ts": st["timestamp"],
                "air_temp_c": st["air_temp_c"],
                "rh_pct": st["rh_pct"],
                "vpd_kpa": st["vpd_kpa"],
                "soil_vwc": st["soil_vwc"],
                "root_ec_ds_m": st["root_ec_ds_m"],
            }
        ]

    def ingest(self, e: Telemetry, now: datetime | None = None) -> tuple[dict[str, Any], bool]:
        from azure.core import MatchConditions
        from azure.core.exceptions import ResourceExistsError, ResourceModifiedError, ResourceNotFoundError

        raw = self.container.get_blob_client(f"events/{e.field_id}/{e.event_id}.json")
        state_blob = self.container.get_blob_client(f"state/{e.field_id}.json")
        body = e.model_dump_json().encode()
        evaluate(e, self.get(e.field_id), now=now)
        try:
            raw.upload_blob(body, overwrite=False)
        except ResourceExistsError:
            if raw.download_blob().readall() != body:
                raise ValueError("Duplicate event_id with conflicting payload")

        for _ in range(8):
            try:
                dl = state_blob.download_blob()
                old = json.loads(dl.readall())
                etag = dl.properties.etag
            except ResourceNotFoundError:
                old, etag = None, None
            new_state, applied = evaluate(e, old, now=now)
            if not applied:
                return new_state, False
            try:
                if etag:
                    state_blob.upload_blob(json.dumps(new_state), overwrite=True, etag=etag, match_condition=MatchConditions.IfNotModified)
                else:
                    state_blob.upload_blob(json.dumps(new_state), overwrite=False)
                return new_state, True
            except (ResourceExistsError, ResourceModifiedError):
                continue
        raise RuntimeError("Concurrent blob state conflict; retry")


_LOCAL_SINGLETON: LocalStore | None = None


def get_store() -> LocalStore | BlobStore:
    global _LOCAL_SINGLETON
    if os.getenv("BLOB_ACCOUNT_URL"):
        return BlobStore()
    if _LOCAL_SINGLETON is None or os.getenv("SQLITE_PATH"):
        _LOCAL_SINGLETON = LocalStore()
    return _LOCAL_SINGLETON
