# AgriTwin 3D — Multi-Crop Agricultural Digital Twin (Tomato, Capsicum, Gerbera)

Unified, research-backed agricultural monitoring, yield optimization, fertigation planning, Spore-Cam disease detection, GIS/Google Earth heatmap, and 3D Three.js digital twin platform supporting **Tomato**, **Capsicum**, and **Gerbera** across **Greenhouse (Polyhouse)** and **Open-Field** cultivation.

## Architecture Highlights
- **6 Crop × Environment Engines**: `tomato` (GH & OF), `capsicum` (GH & OF), `gerbera` (GH & Open-Bed/Shade-Net).
- **Agronomic Intelligence**: FAO-56 Penman–Monteith $\text{ET}_o \times K_c$ (open field), greenhouse microclimate radiation/VPD & cocopeat slab drain models, soil physical/chemical suitability ranking, and SciPy A/B-tank mass-balance fertigation solver.
- **ML Yield & Disease**: Grouped farm-season validated Ridge response-surface yield equations + `HistGradientBoostingRegressor` optimizer + 72h disease risk classifiers + Spore-Cam RGB lesion segmentation & severity analysis.
- **3D & GIS Visualization**: Interactive Three.js 3D twin (Blender `.glb` drop-in compatible via `frontend/public/models/<crop>.glb`), clickable IoT probes & Spore Cam, 3D thermal/moisture/EC/NDVI heatmaps, Leaflet satellite view, and Google Earth `.kml` export.
- **Azure-Ready (Student-Credit Optimized)**: Built with [`azure/main.bicep`](azure/main.bicep), DTDL v2 schemas (`azure/dtdl/`), EventHub worker (`app/worker.py`), Blob ETag state store (`app/store.py`), and IoT Hub device replay (`simulator/azure_replay.py`).

## Run Locally
### 1. Backend API (port 8000)
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
### 2. 3D + GIS Frontend (port 5173)
```bash
cd frontend
npm install
npm run dev
```
*(Or run `npm run build` in `frontend/` and serve the entire app directly from `http://127.0.0.1:8000`!)*

### 3. Run Verification Tests
```bash
python -m unittest discover -s tests -v
```
