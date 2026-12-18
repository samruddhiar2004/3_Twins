import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from .engine import evaluate, ROOT

app = FastAPI(title='Capsicum Digital Twin starter', version='0.1.0')
app.mount('/assets', StaticFiles(directory=ROOT / 'assets'), name='assets')


def _db_path() -> Path:
    return Path(os.getenv('SQLITE_PATH', str(ROOT / 'data' / 'capsicum.sqlite')))


def _save_state(mode: str, req: dict, res: dict) -> None:
    db = _db_path()
    db.parent.mkdir(parents=True, exist_ok=True)
    ts = res.get('timestamp_utc') or req.get('timestamp_utc') or datetime.now(timezone.utc).isoformat()
    with sqlite3.connect(db) as conn:
        conn.executescript(
            'CREATE TABLE IF NOT EXISTS states (mode TEXT PRIMARY KEY, updated_utc TEXT, body TEXT);'
            'CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT, updated_utc TEXT, request_json TEXT, response_json TEXT);'
        )
        conn.execute(
            'INSERT INTO events (mode, updated_utc, request_json, response_json) VALUES (?, ?, ?, ?)',
            (mode, ts, json.dumps(req), json.dumps(res)),
        )
        conn.execute(
            'INSERT INTO states (mode, updated_utc, body) VALUES (?, ?, ?) ON CONFLICT(mode) DO UPDATE SET updated_utc=excluded.updated_utc, body=excluded.body',
            (mode, ts, json.dumps(res)),
        )


@app.get('/')
def home():
    return FileResponse(ROOT / 'app' / 'index.html')


@app.get('/health')
def health():
    return {'status': 'ok', 'version': '0.1.0', 'crop': 'capsicum', 'modes': ['greenhouse', 'open_field']}


@app.get('/v1/twins')
def list_twins():
    db = _db_path()
    if not db.exists():
        return {}
    with sqlite3.connect(db) as conn:
        rows = conn.execute('SELECT mode, body FROM states').fetchall()
    return {m: json.loads(b) for m, b in rows}


@app.get('/v1/twins/{mode}')
def get_twin(mode: str):
    if mode not in ('greenhouse', 'open_field'):
        raise HTTPException(404, 'unknown mode')
    db = _db_path()
    if not db.exists():
        raise HTTPException(404, 'no evaluations yet')
    with sqlite3.connect(db) as conn:
        row = conn.execute('SELECT body FROM states WHERE mode=?', (mode,)).fetchone()
    if not row:
        raise HTTPException(404, 'no evaluations yet')
    return json.loads(row[0])


@app.post('/v1/twin/evaluate')
def twin(data: dict):
    try:
        res = evaluate(data)
        _save_state(res['mode'], data, res)
        return res
    except (ValueError, KeyError, TypeError, OverflowError) as e:
        raise HTTPException(422, str(e))
