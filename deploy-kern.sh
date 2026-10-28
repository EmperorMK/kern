#!/usr/bin/env bash
# Kern deploy: uploads the Kern worker to Cloudflare and attaches kern.auxlo.xyz.
# Usage:  CF_API_TOKEN=<your Cloudflare API token> bash deploy-kern.sh
#         (optionally also ADMIN_TOKEN=<secret>; one is generated and printed if unset)
set -euo pipefail
: "${CF_API_TOKEN:?export CF_API_TOKEN=<your Cloudflare API token> first}"
ACCOUNT_ID="44a1ecaec103e8647173ede4e002fc26"
ZONE_ID="cc9eb1eb41aa7894b3493d3017669f04"
D1_ID="c6c8115c-172d-4c4a-bb37-fb24cd4f5bad"
[ -f index.mjs ] || { echo "run this from the folder holding index.mjs"; exit 1; }
if [ -z "${ADMIN_TOKEN:-}" ]; then
  ADMIN_TOKEN="$(openssl rand -hex 32)"
  echo "ADMIN_TOKEN (save this, it is your bootstrap login): $ADMIN_TOKEN"
fi
METADATA='{"main_module":"index.mjs","compatibility_date":"2026-10-01","bindings":[{"type":"d1","name":"DB","id":"'"$D1_ID"'"},{"type":"durable_object_namespace","name":"REPOS","class_name":"KernRepo"},{"type":"secret_text","name":"ADMIN_TOKEN","text":"'"$ADMIN_TOKEN"'"}],"migrations":{"new_tag":"v1","new_sqlite_classes":["KernRepo"]}}'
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
