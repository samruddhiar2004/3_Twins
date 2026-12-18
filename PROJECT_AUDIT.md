# PROJECT_AUDIT.md — Multi-Crop Agricultural Digital Twin (`Tom_Cap_Ger`)

**Audit Date:** 2026-12-18  
**Workspace Root:** `c:\Projects\Tom_Cap_Ger`  
**Audit Scope:** Full inspection of frontend, backend, ML models, simulator, 3D scene builders, configuration files, and Azure stubs prior to incremental Azure cloud integration.

---

## 1. Current Technology Stack

| Layer | Technology / Library | Source Files |
| :--- | :--- | :--- |
| **Frontend UI** | React 18, Vite 6.4.6, Lucide React icons, Leaflet (GIS satellite/map tiles) | [frontend/package.json](frontend/package.json), [frontend/src/App.jsx](frontend/src/App.jsx) |
| **3D Digital Twin** | Three.js (`three`), `OrbitControls`, HTML5 procedural canvas textures, GPU `InstancedMesh` | [frontend/src/components/Scene3D.jsx](frontend/src/components/Scene3D.jsx), `frontend/src/scene/*.js` |
| **Backend API** | Python 3.13, FastAPI (`>=0.115`), Pydantic v2 (`>=2.9`), Uvicorn | [app/main.py](app/main.py), [app/contract.py](app/contract.py), [requirements.txt](requirements.txt) |
| **Persistence (Local)** | SQLite (`data/agritwin.sqlite`) via `LocalStore` | [app/store.py](app/store.py) |
| **Persistence (Cloud Ready)** | `azure-storage-blob`, `azure-identity`, `azure-digitaltwins-core`, `azure-eventhub` | [app/store.py](app/store.py), [app/adt.py](app/adt.py), [azure/main.bicep](azure/main.bicep) |
| **Agronomy & Analytics** | Custom crop-stage rule engine, Penman/FAO-56 ETo reference, A/B tank stoichiometrics, IDW spatial interpolation | [app/engine.py](app/engine.py), [app/fertigation.py](app/fertigation.py), [app/agronomy_analytics.py](app/agronomy_analytics.py), [app/gis_heatmap.py](app/gis_heatmap.py) |
| **AI / ML & Vision** | `scikit-learn` (GBR + Ridge surrogate yield equations), literature-calibrated disease risk, Pillow/NumPy lesion segmentation & SporeCam microscopy, structured RAG | [app/yield_model.py](app/yield_model.py), [app/disease_engine.py](app/disease_engine.py), [app/intelligence.py](app/intelligence.py), `ml/` |
| **Telemetry Simulator** | Diurnal physics simulator + stress scenarios (`normal`, `heatwave`, `monsoon_blight`, `spore_outbreak`, `drought_stress`, `salinity_spike`, `sensor_fault`) | [simulator/engine.py](simulator/engine.py), [simulator/azure_replay.py](simulator/azure_replay.py) |

---

## 2. Existing API Endpoints (`app/main.py`)

- `GET /api/v1/health` — Service status & storage mode (`azure_blob` vs `local_simulation_sqlite`)
- `GET /api/v1/catalog` — Crop configs, soils, and cultivars
- `GET /api/v1/fields` — All 6 farm units (`tom-gh-01`, `tom-of-01`, `cap-gh-01`, `cap-of-01`, `ger-gh-01`, `ger-of-01`)
- `GET /api/v1/overview` — Organization summary across Greenhouse & Open Field
- `GET /api/v1/twins/{field_id}` — Full digital twin state (auto-seeds 8 diurnal points if empty), hardware inventory, yield, fertigation, and disease risk
- `GET /api/v1/unified/{system}` — Combined 3-crop bundle (`greenhouse` or `open_field`)
- `POST /api/v1/telemetry` — Strict Pydantic `Telemetry` ingestion (`schema_version="2.0"`)
- `POST /api/v1/simulator/step` & `POST /api/v1/simulator/seed-all`
- `POST /api/v1/analytics/soil-feasibility` & `POST /api/v1/analytics/compare-systems`
- `GET /api/v1/analytics/forecast/{field_id}` & `GET /api/v1/analytics/anomalies/{field_id}`
- `POST /api/v1/fertigation/solve`, `POST /api/v1/yield/predict`, `POST /api/v1/yield/optimize`
- `GET /api/v1/spore-cam/sample/{field_id}`, `GET /api/v1/spore-cam/microscope/{field_id}`, `GET /api/v1/spore-cam/pathogens`
- `POST /api/v1/disease/risk` & `POST /api/v1/disease/analyze-image`
- `GET /api/v1/gis/heatmaps/{field_id}` & `GET /api/v1/gis/kml/{field_id}`
- `POST /api/v1/assistant/ask` — Grounded AI Agronomist RAG endpoint
- `POST /api/v1/approvals` & `GET /api/v1/approvals/{field_id}` — Human-in-the-loop approval ledger

---

## 3. Storage, Environment & Deployment Audit Findings

1. **Greenhouse vs. Open-Field Separation:** Cleanly separated in [config/farms.json](config/farms.json) and `config/crops/{crop}_{system}.json` across climate, soil/substrate (`cocopeat` allowed only in `greenhouse`), water demand, and 3D builders (`greenhouse.js` vs `openField.js`).
2. **Data Provenance:** Currently 100% local simulated telemetry (`data_source: "simulated_telemetry"`) and calibrated literature benchmarks (`ml/data/*.csv`); no physical hardware is connected.
3. **Azure Storage Gaps Identified:**
   - `BlobStore` in [app/store.py](app/store.py) currently checks `BLOB_ACCOUNT_URL` with `DefaultAzureCredential` and stores under `events/{field_id}/{event_id}.json` + `state/{field_id}.json`, rather than supporting `AZURE_STORAGE_CONNECTION_STRING` or the hierarchical container layout (`simulated/greenhouse/`, `simulated/open-field/`, `simulated/sporecam/`, `historical/`, `images/`, `model-artifacts/`, `reports/`).
   - `BlobStore.get_history()` currently returns only the single latest snapshot instead of stored historical time-series blobs.
   - No `.env.example`, App Service `$PORT` startup script, or `AZURE_DEPLOYMENT_GUIDE.md` exists yet.
   - `Dockerfile` copies backend directories (`app`, `config`, `ml`, `simulator`) but does not yet copy `frontend/dist` for single-container serving.
4. **AI/ML Organization Gap Identified:** AI inference currently spans `yield_model.py`, `disease_engine.py`, and `intelligence.py`; adding a clean `ai_engine/` package (`model_interface.py`, `model_registry_placeholder.py`, `disease_risk.py`, `irrigation_advisor.py`) will standardize Azure ML handoff without breaking existing routes.
