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
  # Pass the exact login server; the CLI resolves the registry through ARM.
  az acr login --name "$server" --only-show-errors
done
