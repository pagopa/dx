#!/bin/bash
set -euo pipefail

# A nested list produces one TSV row; a flat list produces two lines.
if ! credentials="$(az account get-access-token \
  --resource https://containerregistry.azure.net \
  --query '[[accessToken, tenant]]' --output tsv --only-show-errors)"; then
  echo "::error::Could not get an ACR access token. Sign in to Azure CLI before calling this action." >&2
  exit 1
fi
IFS=$'\t' read -r access_token tenant <<< "$credentials"
if [[ -z "$access_token" || -z "$tenant" ]]; then
  echo "::error::Azure CLI did not return an ACR access token and tenant." >&2
  exit 1
fi

# Exchange the Entra token at the exact login server. No Azure resource lookup or admin fallback.
if ! refresh_token="$(printf '%s' "$access_token" | curl --disable --proto '=https' --max-time 30 --fail --silent --show-error \
  --data-urlencode 'grant_type=access_token' \
  --data-urlencode "service=$ACR_LOGIN_SERVER" \
  --data-urlencode "tenant=$tenant" \
  --data-urlencode 'access_token@-' \
  "https://$ACR_LOGIN_SERVER/oauth2/exchange" | jq -er '.refresh_token | strings | select(length > 0)')" || [[ -z "$refresh_token" ]]; then
  echo "::error::Could not exchange the Azure CLI token at ACR. Check registry connectivity and the identity's registry permissions." >&2
  exit 1
fi
printf '%s' "$refresh_token" | docker login "$ACR_LOGIN_SERVER" \
  --username 00000000-0000-0000-0000-000000000000 --password-stdin
