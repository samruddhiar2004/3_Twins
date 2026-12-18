# AZURE_IMPLEMENTATION_PLAN.md — Phased Azure Integration Roadmap

**Subscription Target:** Azure for Students (strict cost control — no idle VMs, no GPU clusters, no auto-provisioned paid endpoints).

## Target Initial Cloud Flow (Simulated Data -> Azure Blob -> FastAPI -> Digital Twin)

```text
Python Telemetry Simulator -> Azure Blob Storage (agriculture-data/) -> FastAPI Backend -> Digital Twin UI
```

## Phased Rollout Plan

| Phase | Deliverable | Key Files / Modules | Verification Gate |
| :--- | :--- | :--- | :--- |
| **Phase 1 (Current)** | Full repository audit, current architecture mapping, `.gitignore`, `.env.example`, and Azure roadmap | `PROJECT_AUDIT.md`, `CURRENT_ARCHITECTURE.md`, `AZURE_IMPLEMENTATION_PLAN.md`, `.gitignore`, `.env.example` | All 7 existing tests pass (`unittest`) |
| **Phase 2** | Standard telemetry schema (`environment_id`, `zone_id`/`plot_id`, `crop_id`, `sensor_id`, `data_source: SIMULATED`, `schema_version`) + `TELEMETRY_SCHEMA.md` | `app/telemetry_schema.py`, `TELEMETRY_SCHEMA.md` | Schema validation tests for GH, OF & SporeCam |
| **Phase 3** | Standalone continuous/one-shot CLI simulator (`simulator.py`) supporting separate GH, OF & SporeCam streams | `simulator/simulator.py`, sample JSON records | Generates unique non-identical records across zones/plots |
| **Phase 4** | Azure Blob Storage client (`azure-storage-blob`) organizing `agriculture-data/simulated/{greenhouse,open-field,sporecam}/`, `historical/`, `images/`, `model-artifacts/`, `reports/` with duplicate protection & automatic Local SQLite fallback | `app/blob_storage.py`, `app/store.py` | Upload/read/history + simulated Azure failure fallback test |
| **Phase 5** | Additive compatibility FastAPI endpoints (`/api/health`, `/api/overview`, `/api/greenhouse/*`, `/api/open-field/*`, `/api/sporecam/status`, `/api/analytics/history`, `/api/ai/*`, `/api/system/data-source`, `/api/simulation/*`) preserving `/api/v1/*` | `app/main.py` | FastAPI `TestClient` checks on all new + existing routes |
| **Phase 6** | Frontend API data-source indicator & simulation controls wired transparently without breaking 3D scenes | `frontend/src/api.js`, `frontend/src/App.jsx` | Vite build + browser console/network check |
| **Phase 7** | Modular `ai_engine/` abstraction (`disease_risk.py`, `irrigation_advisor.py`, `model_interface.py`, `model_registry_placeholder.py`) + `AI_ML_ROADMAP.md` | `ai_engine/*.py`, `AI_ML_ROADMAP.md` | Explainable baseline predictions + rule provenance check |
| **Phase 8** | Azure App Service readiness (`PORT` binding, `startup.sh`, `Dockerfile` with `frontend/dist`, CORS config, `AZURE_DEPLOYMENT_GUIDE.md`) | `startup.sh`, `Dockerfile`, `AZURE_DEPLOYMENT_GUIDE.md` | Local startup script & health probe verification |
| **Phase 9** | Complete end-to-end documentation (`TARGET_AZURE_ARCHITECTURE.md`, `COST_AND_RESOURCE_GUIDE.md`, `TEST_RESULTS.md`, `README.md`) | `*.md` | Full test suite + documented cloud/local test results |
