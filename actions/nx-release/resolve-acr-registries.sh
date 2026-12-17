#!/usr/bin/env bash
set -euo pipefail

IFS=, read -r -a projects <<< "$PUBLISHER_PROJECTS"
registries=""
for project in "${projects[@]}"; do
  registry="$(npx nx show project "$project" --json | jq -er '
    if .targets["nx-release-publish"].executor == "@pagopa/nx-docker:release-publish"
    then ((.targets["docker:push"].options.imageName // "") | split("/") | first // "")
    else "" end
  ')"
  if [[ "$registry" == *.azurecr.io ]]; then
    [[ "$registry" =~ ^[a-z0-9]+(-[a-z0-9]+)?\.azurecr\.io$ ]] || {
      echo "::error::Invalid ACR login server in project '$project'." >&2
      exit 1
    }
    if [[ " $registries " != *" $registry "* ]]; then
      registries="${registries:+$registries }$registry"
    fi
  fi
done
printf 'acr_registries=%s\n' "$registries" >> "$GITHUB_OUTPUT"
