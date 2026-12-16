"""Launch and supervise all four crop digital twin FastAPI dashboards on ports 8000-8003."""
from __future__ import annotations

import os
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PYTHON = str(ROOT / ".venv" / "Scripts" / "python.exe")
if not Path(PYTHON).exists():
    PYTHON = sys.executable

SERVICES = [
    {
        "name": "capsicum_twin",
        "cwd": ROOT / "capsicum_twin",
        "app": "app.api:app",
        "port": 8000,
        "sqlite": ROOT / "capsicum_twin" / "data" / "capsicum.sqlite",
    },
    {
        "name": "Tomato_Open_Field",
        "cwd": ROOT / "Tomato_Open_Field",
        "app": "app.main:app",
        "port": 8001,
        "sqlite": ROOT / "Tomato_Open_Field" / "data" / "tomof.sqlite",
    },
    {
        "name": "Tomato_Greenhouse",
        "cwd": ROOT / "Tomato_Greenhouse",
        "app": "app.main:app",
        "port": 8002,
        "sqlite": ROOT / "Tomato_Greenhouse" / "data" / "tomgh.sqlite",
    },
    {
        "name": "Gerbera_Greenhouse",
        "cwd": ROOT / "Gerbera_Greenhouse",
        "app": "app.main:app",
        "port": 8003,
        "sqlite": ROOT / "Gerbera_Greenhouse" / "data" / "gergh.sqlite",
    },
]


def main() -> None:
    token = os.getenv("API_TOKEN", "local-twin-dev-token")
    host = os.getenv("HOST", "127.0.0.1")
    procs: list[tuple[str, subprocess.Popen]] = []

    print(f"Starting 4 crop digital twin dashboards (API_TOKEN={token})...", flush=True)
    for svc in SERVICES:
        svc["sqlite"].parent.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env["API_TOKEN"] = token
        env["ENABLE_HTTP_INGEST"] = "true"
        env["SQLITE_PATH"] = str(svc["sqlite"])
        cmd = [
            PYTHON,
            "-m",
            "uvicorn",
            svc["app"],
            "--host",
            host,
            "--port",
            str(svc["port"]),
        ]
        proc = subprocess.Popen(cmd, cwd=str(svc["cwd"]), env=env)
        procs.append((svc["name"], proc))
        print(f"  [{svc['name']}] -> http://{host}:{svc['port']} (SQLite: {svc['sqlite']})", flush=True)

    def shutdown(*_args):
        for name, proc in procs:
            if proc.poll() is None:
                proc.terminate()
        sys.exit(0)

    signal.signal(signal.SIGINT, shutdown)
    signal.signal(signal.SIGTERM, shutdown)

    try:
        while True:
            for name, proc in procs:
                code = proc.poll()
                if code is not None:
                    raise RuntimeError(f"Service {name} exited unexpectedly with code {code}")
            time.sleep(2)
    except KeyboardInterrupt:
        shutdown()


if __name__ == "__main__":
    main()
