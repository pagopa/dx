#!/usr/bin/env bash
set -euo pipefail

api_key="$(
  az staticwebapp secrets list \
    --name "$STATIC_WEB_APP_NAME" \
    --resource-group "$RESOURCE_GROUP_NAME" \
    --output json |
    jq -er '.properties.apiKey | select(type == "string" and length > 0)'
)"

printf '::add-mask::%s\n' "$api_key"
printf 'api_key=%s\n' "$api_key" >> "$GITHUB_OUTPUT"
