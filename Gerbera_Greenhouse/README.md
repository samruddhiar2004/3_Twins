# Gerbera greenhouse digital twin | DevOps pilot package

Independent, review-only service for the production system defined in `config/agronomy.json`. Start with `docs/SOP.md` and `docs/TELEMETRY.md`; `azure/README.md` covers Azure and `docs/VALIDATION.md` covers scientific release gates. Nutrient weekly CSV is in `config/weekly_nutrients.csv`; JSON product recipe is authoritative. No credentials, trained models or tenant resources included.

## Run locally
Python 3.12 recommended. From this directory:
```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install pytest httpx
python -m pytest -q
export API_TOKEN=$(python -c 'import secrets; print(secrets.token_urlsafe(32))')
export ENABLE_HTTP_INGEST=true
uvicorn app.main:app --host 127.0.0.1 --port 8000
```
In another shell set the same API_TOKEN, run `python examples/send.py`, open http://127.0.0.1:8000 and enter token. Demo crop has a fixed transplant date; adjust registry to about 90 days before today before a fresh demonstration. Delete demo SQLite file only for disposable local demo reset. For Docker use `docker compose up --build` with API_TOKEN exported. No HTTP ingress to internet. When running both packages locally, choose different ports / separate databases (`--port 8001`, `API_URL=http://127.0.0.1:8001`; change compose host port for second package).

## Deploy to Azure
Read azure/README.md. `azure/deploy.sh` deploys two Container Apps into existing Azure resources, using IoT Hub Event Hubs-compatible feed and ADT DTDL model. Separate state and checkpoints by crop and system. `config/farms.json` is a demo registry; replace and validate before build. Blob state uses conditional writes. Use approved internal API access. CLI cloud execution and Docker image build require DevOps acceptance.

## File map
- app/contract.py – strict telemetry validation; app/engine.py – rules, twin state, VPD and optional GDD, irrigation, nutrient budget, disease/scout rules; app/store.py – SQLite and Azure Blob; app/worker.py – IoT consumer, quarantine, checkpoints; app/adt.py – model and projection; app/main.py – FastAPI; app/ml_inference.py – optional validated-model inference.
- config/ – cultivar references, site registry, weekly A/B tank recipe and rules metadata; schemas/ – JSON Schema and DTDL v2; examples/ – local and IoT replay plus hourly aggregation; ml/ – real-data training template, no trained model; static/ – visual crop twin and review dashboard; tests/ – local checks; docs/ – agronomy SOP and integration guide; azure/ – deployment script and runbook.
