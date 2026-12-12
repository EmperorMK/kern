#!/usr/bin/env bash
# Kern deploy: uploads the Kern worker to Cloudflare and attaches kern.auxlo.xyz.
# Usage:  CF_API_TOKEN=<your Cloudflare API token> bash deploy-kern.sh
# Needs curl and the two files beside it: index.mjs (the worker bundle) and this script.
# The bundle must be uploaded with the ES-module content type on the code part;
# Cloudflare rejects the same bytes sent as plain application/javascript.
set -euo pipefail
: "${CF_API_TOKEN:?export CF_API_TOKEN=<your Cloudflare API token> first}"
ACCOUNT_ID="44a1ecaec103e8647173ede4e002fc26"
ZONE_ID="cc9eb1eb41aa7894b3493d3017669f04"
ADMIN_TOKEN="${ADMIN_TOKEN:?export ADMIN_TOKEN=<the worker admin token> first}"
[ -f index.mjs ] || { echo "run this from the folder holding index.mjs"; exit 1; }
METADATA='{"main_module":"index.mjs","compatibility_date":"2026-10-01","bindings":[{"type":"durable_object_namespace","name":"REPOS","class_name":"KernRepo"},{"type":"durable_object_namespace","name":"REGISTRY","class_name":"KernRegistry"},{"type":"secret_text","name":"ADMIN_TOKEN","text":"'"$ADMIN_TOKEN"'"}],"migrations":{"new_tag":"v1","new_sqlite_classes":["KernRepo","KernRegistry"]}}'
echo "== uploading worker kern =="
curl -sSf -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/kern" \
  -H "Authorization: Bearer $CF_API_TOKEN" \
  -F "metadata=$METADATA;type=application/json" \
  -F "index.mjs=@index.mjs;type=application/javascript+module"
echo
echo "== attaching kern.auxlo.xyz =="
curl -sSf -X PUT "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/domains" \
  -H "Authorization: Bearer $CF_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"environment":"production","hostname":"kern.auxlo.xyz","service":"kern","zone_id":"'"$ZONE_ID"'"}'
echo
echo "Done. Give DNS a minute, then: curl https://kern.auxlo.xyz/kern/health"
