#!/usr/bin/env bash
# Creates billable resources; requires explicit operator choice. Private ingress; not tested in Azure.
set -euo pipefail
: "${RG:?Set RG}" "${LOCATION:?Set LOCATION}" "${ACR:?Set globally unique ACR}" "${ENV:?Set Container Apps environment}" "${APP:?Set app name}"
[[ "${APPROVE_COST:-}" == YES ]] || { echo 'Set APPROVE_COST=YES after budget review'; exit 1; }
az group create -n "$RG" -l "$LOCATION"
az acr create -g "$RG" -n "$ACR" --sku Basic
az acr build -r "$ACR" -t capsicum-twin:0.1.0 .
az containerapp env create -g "$RG" -n "$ENV" -l "$LOCATION" --internal-only
# Network prerequisites for internal environment vary by region/config; review Azure CLI before running.
# Create user-assigned managed identity with AcrPull; use it to pull image.
ID=$(az identity create -g "$RG" -n "${APP}-identity" --query id -o tsv)
PID=$(az identity show -g "$RG" -n "${APP}-identity" --query principalId -o tsv)
ACRID=$(az acr show -g "$RG" -n "$ACR" --query id -o tsv)
az role assignment create --assignee-object-id "$PID" --assignee-principal-type ServicePrincipal --role AcrPull --scope "$ACRID"
az containerapp create -g "$RG" -n "$APP" --environment "$ENV" --image "$ACR.azurecr.io/capsicum-twin:0.1.0" --user-assigned "$ID" --registry-server "$ACR.azurecr.io" --registry-identity "$ID" --ingress internal --target-port 8000 --min-replicas 0 --max-replicas 2
