#!/bin/bash

# Log Docker in to each ACR with the active Azure CLI session (OIDC).
set -euo pipefail

read -r -a servers <<< "$(tr '\n' ' ' <<< "${LOGIN_SERVERS:-}")"
if [ "${#servers[@]}" -eq 0 ]; then
  echo "::error::login-servers must list at least one ACR login server." >&2
  exit 1
fi

for server in "${servers[@]}"; do
  if ! [[ "$server" =~ ^[a-z0-9]{5,50}(-[a-z0-9]+)?\.azurecr\.io$ ]]; then
    echo "::error::'$server' is not an Azure public cloud ACR login server." >&2
    exit 1
  fi
done

for server in "${servers[@]}"; do
  # --name accepts the exact login server: the CLI strips the suffix and any
  # DNS hash to get the registry name, then reads the registry through ARM in
  # the current subscription (App CD's Reader) to get the real login server.
  # --resource-group is omitted because Nx only knows the login server.
  az acr login --name "$server" --only-show-errors
done
