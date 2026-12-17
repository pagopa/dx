#!/usr/bin/env bash
set -euo pipefail

error() {
  echo "::error::$1" >&2
  exit 1
}

registry_pattern='[a-z0-9]+(-[a-z0-9]+)?\.azurecr\.io'
repository_pattern='[a-z0-9]+(([._]|__|-+|/)[a-z0-9]+)*'
tag_pattern='[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}'

exchange_token() {
  local registry="$1"
  printf '%s' "$azure_token" | curl --disable --proto '=https' --max-time 30 --fail --silent --show-error \
    --data-urlencode 'grant_type=access_token' --data-urlencode "service=$registry" \
    --data-urlencode "tenant=$ARM_TENANT_ID" --data-urlencode 'access_token@-' \
    "https://$registry/oauth2/exchange" | jq -er '.refresh_token | strings | select(length > 0)'
}

if [[ -n "$ACR_IMAGE" && -z "$ACR_REGISTRIES" ]]; then
  [[ "$ACR_IMAGE" =~ ^${registry_pattern}/${repository_pattern}:${tag_pattern}$ ]] ||
    error "Expected a tagged Azure Container Registry image."
  registry="${ACR_IMAGE%%/*}"
elif [[ -z "$ACR_IMAGE" && -n "$ACR_REGISTRIES" ]]; then
  read -r -a registries <<< "$ACR_REGISTRIES"
  [[ -n "${registries[0]:-}" ]] || error "No ACR login servers supplied."
  for registry in "${registries[@]}"; do
    [[ "$registry" =~ ^${registry_pattern}$ ]] || error "Expected an Azure Container Registry login server."
  done
else
  error "Supply either an ACR image or ACR login servers."
fi

[[ -n "${ARM_CLIENT_ID:-}" && -n "${ARM_TENANT_ID:-}" && -n "${ARM_SUBSCRIPTION_ID:-}" ]] ||
  error "ARM_CLIENT_ID, ARM_TENANT_ID and ARM_SUBSCRIPTION_ID are required for ACR authentication."
azure_token="$(az account get-access-token --resource https://containerregistry.azure.net \
  --query accessToken --output tsv --only-show-errors)"
[[ -n "$azure_token" ]] || error "Azure CLI returned no ACR access token."

if [[ -z "$ACR_IMAGE" ]]; then
  for registry in "${registries[@]}"; do
    refresh_token="$(exchange_token "$registry")"
    printf '%s' "$refresh_token" | docker login "$registry" \
      --username 00000000-0000-0000-0000-000000000000 --password-stdin
  done
else
  repository="${ACR_IMAGE#*/}"
  tag="${repository##*:}"
  repository="${repository%:*}"
  refresh_token="$(exchange_token "$registry")"
  pull_token="$(printf '%s' "$refresh_token" | curl --disable --proto '=https' --max-time 30 --fail --silent --show-error \
    --data-urlencode 'grant_type=refresh_token' --data-urlencode "service=$registry" \
    --data-urlencode "scope=repository:$repository:pull" --data-urlencode 'refresh_token@-' \
    "https://$registry/oauth2/token" | jq -er '.access_token | strings | select(length > 0)')"
  digest="$(printf 'Authorization: Bearer %s\n' "$pull_token" | curl --disable --proto '=https' \
    --max-time 30 --fail --silent --show-error --head --output /dev/null \
    --write-out '%header{docker-content-digest}' --header @- \
    --header 'Accept: application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json' \
    "https://$registry/v2/$repository/manifests/$tag")"
  [[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || error "ACR returned no valid image digest."
  printf 'image=%s/%s@%s\n' "$registry" "$repository" "$digest" >> "$GITHUB_OUTPUT"
fi
