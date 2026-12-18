# Capsicum Digital Twin | ADT/VP SPCOEAI proposed starter | v0.1.0
Date: 12 Dec 2026. Sweet bell pepper only. Greenhouse target 100 MT/acre; open-field 40 MT/acre; aspirational and not guaranteed. All assets are synthetic or reference scenarios. No real sensor/API credentials, live data, trained ML, validated IP title or actual Azure resources included.

## Run locally
Python 3.11 or 3.12: `python -m venv .venv`; activate it; `pip install -r requirements.txt`; `python -m pytest -q`; `uvicorn app.api:app --host 127.0.0.1 --port 8000`. Open http://127.0.0.1:8000 for dashboard, `/docs` for API. Docker: `docker build -t capsicum-twin:demo .` then `docker run --rm -p 127.0.0.1:8000:8000 capsicum-twin:demo`. Sample JSON timestamp is deliberately historical: change to current UTC for simulated fresh-data test only. The dashboard supplies fresh synthetic inputs; no real devices. API unauthenticated; local-only or private demo network. Do not use for autonomous control.

## Handover
- `config`: separate modes, weekly reference nutrients (not approved doses), provisional stage and climate parameters.
- `app`: executable rules, index functions, local REST API and stage-photo dashboard.
- `assets`: twelve generated stage illustrations, ten synthetic same-grid maps and manifest.
- `sql`: starter relational schema, incomplete authorization and ingestion implementation.
- `azure`: optional DTDL and billable private demo deployment script, untested in Azure.
- `ml`: optional grouped-holdout training and scoring templates; no trained model.
- `docs`: detailed agronomy/IPM, sensor/RS/Azure architecture, validation and IP, citations and registers.
- `tests`: automated unit tests; `.github/workflows`: CI template.

## First four DevOps sprints
1: schema, mode registry, local demo, safety gates, sensor inventory and agronomy parameter approval. 2: real IoT Hub and vendor API ingestion, timestamps/units/quality, tenant RBAC and audit trail; weather adapters; data retention. 3: licensed raster ingestion, crop mask, map tile service, ground-truth plots, scouting and harvest record UI; build validated greenhouse indoor ET estimator and substrate nutrient balance. 4: fit yield models on actual data, independent validation, improve visual crop twin (3D optional), approval workflow, private Azure staging, security review. Start with one greenhouse and one open field, split by irrigation zone. Do not promote until stage-wise acceptance criteria in docs/04 are met.

## Known gaps
Stage state is DAT-based with GDD mismatch warning and optional scouting override; no continuous growth/fruit cohort simulation. API accepts JSON directly, not production device ingestion. Greenhouse indoor ET must be provided; fertigation tables are offline reference schedules, not an executable dosing algorithm. Pest rules only heuristic scouting, ETLs not populated. Visualisations are 2D illustrations; no calibrated 3D geometry, no field geospatial files. Maps are simulated common grid. Actual yield forecast is a fruit-count scenario, not an AI prediction. Azure script and ML templates not cloud-tested. Dependency ranges must be locked before production. No regulatory/legal IP review performed.
