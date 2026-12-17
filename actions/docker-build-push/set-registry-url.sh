#!/bin/bash
set -euo pipefail

registry_url=ghcr.io
if [[ "$REGISTRY_CHOICE" == acr ]]; then
  # Match Azure public-cloud login servers with or without a DNL hash.
  if [[ ! "$ACR_LOGIN_SERVER" =~ ^[a-z0-9]+(-[a-z0-9]+)?\.azurecr\.io$ ]]; then
    echo "::error::acr_login_server must be an Azure Container Registry hostname (e.g., myregistry.azurecr.io), without a scheme, port, or path." >&2
    exit 1
  fi
  registry_url="$ACR_LOGIN_SERVER"
  IMAGE_NAME="$(printf '%s' "$IMAGE_NAME" | tr '[:upper:]' '[:lower:]')"
  component='[a-z0-9]+(([._]|__|-+)[a-z0-9]+)*'
  if [[ ! "$IMAGE_NAME" =~ ^$component(/$component)*$ ]]; then
    echo "::error::docker_image_name must be a Docker repository path without a registry, tag, or digest." >&2
    exit 1
  fi
elif [[ "$REGISTRY_CHOICE" == ecr && "$PUSH_TO_REGISTRY" == true ]]; then
  registry_url="$ECR_REGISTRY"
fi

printf 'registry_url=%s\nimage_uri=%s/%s\n' "$registry_url" "$registry_url" "$IMAGE_NAME" >> "$GITHUB_OUTPUT"
