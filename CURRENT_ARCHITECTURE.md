# CURRENT_ARCHITECTURE.md — Existing Digital Twin System Flow

## 1. High-Level Local Architecture (Pre-Azure Blob Expansion)

```text
+-------------------------------------------------------------------+
|  Python Simulator (simulator/engine.py)                           |
|  - Diurnal physics (Temp, RH, PAR, CO2, Solar, Wind, Rain)        |
|  - Soil VWC (15cm/30cm), EC, pH, Leaf/Crown Wetness               |
|  - SporeCam RGB + 400x Microscope Trap + Thermal Delta            |
+-------------------------------+-----------------------------------+
                                | Telemetry (Pydantic v2 schema 2.0)
                                v
+-------------------------------------------------------------------+
|  Rule & Persistence Layer (app/engine.py + app/store.py)          |
|  - Evaluates VPD, FAST DSV, Botrytis/Late Blight/Salinity alerts  |
|  - LocalStore (SQLite: data/agritwin.sqlite)                      |
|    [states | events | telemetry_history | approvals]              |
+-------------------------------+-----------------------------------+
                                |
                                v
+-------------------------------------------------------------------+
|  FastAPI Backend (app/main.py)                                    |
|  - Twin state, Fertigation A/B, Soil Feasibility, Yield GBR/Ridge |
|  - Disease Risk + CV Lesion Mask, Microclimate 24h Forecast       |
|  - Sensor Anomaly Detector, Grounded RAG, GIS IDW & KML           |
|  - Serves compiled React static bundle (frontend/dist/) at /      |
+-------------------------------+-----------------------------------+
                                | REST JSON (/api/v1/*)
                                v
+-------------------------------------------------------------------+
|  React + Vite + Three.js + Leaflet Frontend (frontend/src/)       |
|  - Overview (GH vs Open-Field Unified Operations)                 |
|  - 3D Greenhouse (Sawtooth GI Polyhouse + Utility Annex + Crops)  |
|  - 3D Open Field (Graded Plateau + Pond + Fence + Shed + Drone)   |
|  - Telemetry, Soil & Fertigation, SporeCam, AI & RAG, GIS Maps    |
+-------------------------------------------------------------------+
```

## 2. Startup Commands (Current Local Windows PowerShell)

```powershell
# Frontend build (already compiled to frontend/dist/)
cd frontend
npm run build
cd ..

# Backend + Static UI server (port 8010 used when 8000 is occupied)
uvicorn app.main:app --host 127.0.0.1 --port 8010

# Unit & integration test suite
python -m unittest discover -s tests -v
```
