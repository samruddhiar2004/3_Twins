# 3_Twins — Multi-Crop 3D Digital Twin & Open-Field Platform

Unified, **review-only** (`approval_required: true`) agricultural Digital Twin suite for **Baramati, Maharashtra (`18.15°N, 74.58°E`)**, combining **Greenhouse (Polyhouse)** and **Open-Field** systems across three crops:

1. **Capsicum (`capsicum_twin/`)** — Greenhouse & Open-Field modes (`port 8000`)
2. **Tomato Open-Field (`Tomato_Open_Field/`)** — Drip-irrigated FAO-56 + FAST DSV (`port 8001`)
3. **Tomato Greenhouse (`Tomato_Greenhouse/`)** — Naturally ventilated polyhouse (`port 8002`)
4. **Gerbera Greenhouse (`Gerbera_Greenhouse/`)** — Raised-bed cut-flower polyhouse with TNAU A/B tank schedule (`port 8003`)
5. **3D Digital Twin Website & Android App (`web_twin/` + `twin_gateway/` + `blender_assets/`)** — Blender 5.3 `.glb` models rendered live in **Three.js**, complete with **IoT & Fertigation Control Room**, **Temperature/VPD/Fan/Cooling-Pad/Shade-Screen drivers**, **Open-Field AWS Weather Station**, **Sentinel-2 NDVI 3D overlay**, and **AI/ML risk & yield previews** (`port 8080`).

> **Safety Notice:** All agronomic, irrigation, fertigation, climate, and AI/ML outputs are strictly **review-only** (`approval_required: true`). No autonomous valve, pump, or chemical dosing actuation is implemented.

---

## Repository Structure

```text
3_Twins/
├── capsicum_twin/           # Capsicum twin (GH & Open-Field), spectral indices, Sentinel-2 map assets
├── Tomato_Open_Field/       # Open-field tomato twin (FAO-56 ETo, FAST DSV, Helicoverpa ETL)
├── Tomato_Greenhouse/       # Greenhouse tomato twin (Leaf/Grey mould weather screens)
├── Gerbera_Greenhouse/      # Gerbera polyhouse twin (TNAU Tank A/B fertigation, Botrytis screen)
├── blender_assets/          # Blender 5.3 headless Python scripts generating .glb 3D models
├── twin_gateway/            # Unified FastAPI + AI/ML gateway & 3D web server (port 8080)
├── web_twin/                # Three.js + TypeScript web app & Capacitor Android native project
├── hpc/                     # Slurm job array & Python parallel runner (Sentinel-2 + NASA POWER)
├── live_virtual_feed.py     # Real-time Open-Meteo Baramati bridge (HTTP & Azure IoT Hub modes)
├── fetch_gee_maps.py        # Google Earth Engine Sentinel-2 (COPERNICUS/S2_SR_HARMONIZED) exporter
├── run_dashboards.py        # Supervisor launching ports 8000-8003 with isolated SQLite DBs
└── outputs/                 # Generated Open-Meteo Open-Field vs Polyhouse comparison plots
```

---

## Prerequisites

- **Python 3.11 or 3.12**
- **Node.js 18+** and **npm**
- **Blender 5.3** *(optional — prebuilt `.glb` models are already included in `web_twin/public/models/` and `web_twin/dist/models/`, needed only if regenerating 3D assets)*
- **Android Studio / JDK 17 + Android SDK** *(optional — needed only to compile the `.apk` from `web_twin/android/`)*
- **Google Cloud Project + Earth Engine account** *(optional — needed only for live Sentinel-2 downloads via `fetch_gee_maps.py`)*

---

## 1. Clone & Environment Setup

### Windows (PowerShell)
```powershell
git clone https://github.com/samruddhiar2004/3_Twins.git
cd 3_Twins

python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r capsicum_twin\requirements.txt -r Tomato_Open_Field\requirements.txt pytest httpx requests jsonschema pillow matplotlib earthengine-api azure-iot-device scikit-learn pandas joblib
```

### Linux / macOS (Bash)
```bash
git clone https://github.com/samruddhiar2004/3_Twins.git
cd 3_Twins

python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r capsicum_twin/requirements.txt -r Tomato_Open_Field/requirements.txt pytest httpx requests jsonschema pillow matplotlib earthengine-api azure-iot-device scikit-learn pandas joblib
```

---

## 2. Run All Automated Test Suites (28 Tests)

Each crop repository isolates its own `app` package and must be tested from its own directory:

```powershell
# Windows PowerShell
$py = (Resolve-Path ".\.venv\Scripts\python.exe").Path
foreach ($d in @("capsicum_twin", "Tomato_Open_Field", "Tomato_Greenhouse", "Gerbera_Greenhouse")) {
  Push-Location $d; & $py -m pytest -v; Pop-Location
}
```

```bash
# Linux / macOS
for d in capsicum_twin Tomato_Open_Field Tomato_Greenhouse Gerbera_Greenhouse; do
  (cd "$d" && pytest -v)
done
```

---

## 3. Launch the 3D Digital Twin Website & Crop Dashboards

### A. Start the 4 Crop Twin APIs (Ports `8000`–`8003`)
```powershell
.\.venv\Scripts\python.exe run_dashboards.py
```
- `http://127.0.0.1:8000` — **Capsicum** (Open-Field & Greenhouse)
- `http://127.0.0.1:8001` — **Tomato Open-Field** (Bearer token: `local-twin-dev-token`)
- `http://127.0.0.1:8002` — **Tomato Greenhouse** (Bearer token: `local-twin-dev-token`)
- `http://127.0.0.1:8003` — **Gerbera Greenhouse** (Bearer token: `local-twin-dev-token`)

### B. Start the Unified 3D Blender + Three.js Digital Twin (Port `8080`)
In a second terminal:
```powershell
.\.venv\Scripts\python.exe -m uvicorn twin_gateway.server:app --host 127.0.0.1 --port 8080
```
Open **http://127.0.0.1:8080/** in your browser:
- Starts in **Greenhouse Twin** focus (Tomato, Gerbera, Capsicum bays, Cooling Pad, Rotating Exhaust & HAF Fans, Shade Screen, IoT & Fertigation Room).
- Switch to **Combined Campus** or **Open-Field Model** in the top bar to inspect the **External AWS Weather Station**, **Tomato & Capsicum Open-Field beds**, and **Sentinel-2 NDVI 3D terrain overlay**.
- Use the **Climate** tab sliders to simulate temperature/RH/solar changes in real time, and inspect **Fertigation (Tank A/B)**, **SOPs**, and **AI/ML 48h Risk Predictions**.

---

## 4. Stream Live Baramati Weather & Soil Telemetry (Open-Meteo)

With `run_dashboards.py` running, stream real-time hourly weather, FAO-56 ETo, rainfall, and `0–7 cm` / `7–28 cm` soil moisture for Baramati (`18.15, 74.58`) with empirical polyhouse offsets:

```powershell
# Single cycle + generate comparison chart in outputs/baramati_microclimate_comparison.png
.\.venv\Scripts\python.exe live_virtual_feed.py --once --plot

# Continuous polling every 15 minutes
.\.venv\Scripts\python.exe live_virtual_feed.py --interval 900
```

### Azure IoT Hub Mode
```powershell
# Dry-run envelope & DTDL validation
.\.venv\Scripts\python.exe live_virtual_feed.py --mode azure --once --dry-run

# Live Azure IoT Hub streaming (set device connection strings first)
$env:TOMOF_DEVICE_CONN="<your-tomof-device-conn>"
$env:TOMGH_DEVICE_CONN="<your-tomgh-device-conn>"
$env:GERGH_DEVICE_CONN="<your-gergh-device-conn>"
.\.venv\Scripts\python.exe live_virtual_feed.py --mode azure --once
```

---

## 5. Rebuild Blender 3D Assets, Web Bundle & Android App

### Rebuild `.glb` Models (Requires Blender 5.3)
```powershell
.\.venv\Scripts\python.exe blender_assets\build_all.py
```

### Rebuild Three.js Web Bundle (`web_twin/dist/`)
```powershell
cd web_twin
npm.cmd install
npm.cmd run build
```

### Sync & Open Android App (`web_twin/android/`)
```powershell
cd web_twin
.\node_modules\.bin\cap.cmd sync android
```
Open `web_twin/android` in **Android Studio** (with JDK 17 + Android SDK) to build and install the `.apk` on an Android device or emulator (`http://10.0.2.2:8080` is preconfigured as the emulator gateway fallback).

---

## 6. Google Earth Engine Sentinel-2 Pipeline

Authenticate once and run with your Earth Engine-registered Google Cloud Project ID:
```powershell
.\.venv\Scripts\earthengine.exe authenticate
.\.venv\Scripts\python.exe fetch_gee_maps.py --project <YOUR_GCP_PROJECT_ID>
```
Exports `grid.json` and `690x515` RGB `.png` overlays (`NDVI, EVI, NDMI, NDRE, SAVI, VARI`, etc.) into `capsicum_twin/assets/maps/`.

---

## 7. HPC Slurm & NASA POWER Calibration

Run parallel Sentinel-2 zonal index processing and multi-year NASA POWER calibration (`2023-01-01` to `2025-12-31`):
```powershell
# Local multi-process execution
.\.venv\Scripts\python.exe hpc\parallel_runner.py --task all --workers 4 --start 20230101 --end 20251231

# Offline climatology fallback (air-gapped nodes)
.\.venv\Scripts\python.exe hpc\parallel_runner.py --task all --workers 4 --offline-fallback
```
On a Slurm cluster:
```bash
sbatch hpc/run_twin_calibration.slurm
```
