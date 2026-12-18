# Azure Integration Guide (Azure for Students Ready)

This architecture runs **100% locally today** using realistic IoT + weather + Spore Cam simulation and SQLite, and connects directly to Microsoft Azure when physical IoT hardware or live farm feeds are ready.

## Student-Credit-Optimized Topology
1. **Azure IoT Hub (`F1` Free Tier)**: Accepts MQTT/AMQP messages from either `simulator/azure_replay.py` or real ESP32 / Raspberry Pi field gateways + Spore Cams (up to 8,000 msgs/day free).
2. **Azure Container Apps (Consumption Plan)**: Hosts the FastAPI backend (`app.main`) and EventHub telemetry worker (`app.worker`) with scale-to-zero (`min-replicas 0`) when idle.
3. **Azure Blob Storage (`Standard_LRS`)**: Immutable raw telemetry archive (`events/...`), Spore Cam snapshots, and trained `.onnx` / `.joblib` models.
4. **Azure Database for PostgreSQL Flexible Server (`Standard_B1ms`)**: Eligible for Azure for Students 12-month free allowance; stores multi-crop time-series history, GIS polygons, and human approval logs.
5. **Azure Digital Twins (`ADT`)**: Projects compact zone & Spore-Cam state summaries using `azure/dtdl/CropZone.json` and `SporeCamera.json` (never raw 1-minute rasters, keeping ADT operation costs minimal).

## Provision & Connect Later
```bash
az group create -n agritwin-rg -l centralindia
az deployment group create -g agritwin-rg -f azure/main.bicep -p pgAdminPassword='<STRONG_PASSWORD>'
# Register DTDL models:
ADT_URL="https://<adt-host>" python -m app.adt
# Replay simulated or real hardware telemetry into IoT Hub:
DEVICE_CONNECTION_STRING="<device-conn-str>" python -m simulator.azure_replay --field tom-gh-01 --count 5
```
