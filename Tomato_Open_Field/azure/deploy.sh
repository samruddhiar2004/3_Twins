#!/usr/bin/env bash
# Existing Azure resources; deploy pilot API and worker. Run from repository root.
set -euo pipefail
: "${RG:?}" "${ACR:?}" "${ACA_ENV:?}" "${IOT_HUB:?}" "${STORAGE:?}" "${ADT_NAME:?}" "${API_TOKEN:?}" "${IOT_EVENTHUB_CONNECTION:?}" "${IMAGE_TAG:?use unique immutable release tag}"
PREFIX=$(python -c 'import json;print(json.load(open("config/agronomy.json"))["twin_prefix"])')
GROUP="$PREFIX-cg"; STATE="$PREFIX-state"; CHECKPOINT="$PREFIX-checkpoint"; IDENT="$PREFIX-identity"
az extension add --name containerapp --upgrade --only-show-errors
az extension add --name azure-iot --upgrade --only-show-errors
az identity create -g "$RG" -n "$IDENT" -o none
ID=$(az identity show -g "$RG" -n "$IDENT" --query id -o tsv); PID=$(az identity show -g "$RG" -n "$IDENT" --query principalId -o tsv); CID=$(az identity show -g "$RG" -n "$IDENT" --query clientId -o tsv)
STID=$(az storage account show -g "$RG" -n "$STORAGE" --query id -o tsv); ACRID=$(az acr show -g "$RG" -n "$ACR" --query id -o tsv); DTID=$(az dt show -g "$RG" -n "$ADT_NAME" --query id -o tsv); DTURL="https://$(az dt show -g "$RG" -n "$ADT_NAME" --query hostName -o tsv)"
for spec in "$STID|Storage Blob Data Contributor" "$ACRID|AcrPull" "$DTID|Azure Digital Twins Data Owner"; do
 scope=${spec%%|*}; role=${spec#*|}; if [[ $(az role assignment list --assignee "$PID" --scope "$scope" --query "[?roleDefinitionName=='$role'] | length(@)" -o tsv) == 0 ]]; then az role assignment create --assignee-object-id "$PID" --assignee-principal-type ServicePrincipal --role "$role" --scope "$scope" -o none; fi
done
# Operator must have Blob Data Contributor and ADT Data Owner already; grant separately via governance.
for c in "$STATE" "$CHECKPOINT"; do az storage container create --account-name "$STORAGE" --name "$c" --auth-mode login -o none; done
az iot hub consumer-group create -g "$RG" --hub-name "$IOT_HUB" --name "$GROUP" -o none
ADT_URL="$DTURL" python -m app.adt
az acr build -r "$ACR" -t "$PREFIX:$IMAGE_TAG" . -o none
SERVER=$(az acr show -g "$RG" -n "$ACR" --query loginServer -o tsv); IMAGE="$SERVER/$PREFIX:$IMAGE_TAG"; ACCOUNT="https://$STORAGE.blob.core.windows.net"
# Private internal ingress by default; create-only release script (existing apps: use runbook).
az containerapp create -g "$RG" -n "$PREFIX-api" --environment "$ACA_ENV" --image "$IMAGE" --user-assigned "$ID" --registry-server "$SERVER" --registry-identity "$ID" --ingress internal --target-port 8000 --min-replicas 1 --max-replicas 1 --secrets "api-token=$API_TOKEN" --env-vars "API_TOKEN=secretref:api-token" "AZURE_CLIENT_ID=$CID" "BLOB_ACCOUNT_URL=$ACCOUNT" "STATE_CONTAINER=$STATE" 'ENABLE_HTTP_INGEST=false' -o none
az containerapp create -g "$RG" -n "$PREFIX-worker" --environment "$ACA_ENV" --image "$IMAGE" --user-assigned "$ID" --registry-server "$SERVER" --registry-identity "$ID" --min-replicas 1 --max-replicas 1 --command python --args /srv/worker_entry.py --secrets "iot-connection=$IOT_EVENTHUB_CONNECTION" --env-vars "IOT_EVENTHUB_CONNECTION=secretref:iot-connection" "AZURE_CLIENT_ID=$CID" "BLOB_ACCOUNT_URL=$ACCOUNT" "STATE_CONTAINER=$STATE" "CHECKPOINT_CONTAINER=$CHECKPOINT" "CONSUMER_GROUP=$GROUP" "ADT_URL=$DTURL" -o none
printf 'Created %s-api and %s-worker; verify logs and smoke test internally.\n' "$PREFIX" "$PREFIX"
