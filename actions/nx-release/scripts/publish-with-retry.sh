#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PENDING_PROJECTS="${1:?Pass the comma-separated publisher projects}"
PUBLISH_LOG="$(mktemp)"
trap 'rm -f "$PUBLISH_LOG"' EXIT

while [[ -n "$PENDING_PROJECTS" ]]; do
  if npx nx release publish --projects="$PENDING_PROJECTS" --output-style=static 2>&1 | tee "$PUBLISH_LOG"; then
    break
  elif (( PIPESTATUS[1] != 0 )); then
    echo "::error::Failed to capture Nx publish output"
    exit 1
  fi

  NEXT_PROJECTS="$(node "$SCRIPT_DIR/classify-publish-failures.js" "$PUBLISH_LOG" "$PENDING_PROJECTS")"
  if [[ "$NEXT_PROJECTS" == "$PENDING_PROJECTS" ]]; then
    echo "::error::Publish retry made no progress"
    exit 1
  fi
  PENDING_PROJECTS="$NEXT_PROJECTS"
done
