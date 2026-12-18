#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

write_data_output() {
  local data="$1"
  printf '%s\n' "$data"
  {
    echo 'data<<DNS_DELEGATION_DATA_EOF'
    printf '%s\n' "$data"
    echo 'DNS_DELEGATION_DATA_EOF'
  } >> "${GITHUB_OUTPUT:?GITHUB_OUTPUT must be set}"
}

case "${OPERATION:-}" in
  collect-parent)
    data="$(bash "$SCRIPT_DIR/check-dns-delegations.sh" collect-parent \
      --zone "${ZONE:?ZONE must be set for collect-parent}")"
    write_data_output "$data"
    ;;
  collect-children)
    data="$(bash "$SCRIPT_DIR/check-dns-delegations.sh" collect-children \
      --zone "${ZONE:?ZONE must be set for collect-children}" \
      --labels "${LABELS:?LABELS must be set for collect-children}")"
    write_data_output "$data"
    ;;
  compare)
    bash "$SCRIPT_DIR/check-dns-delegations.sh" compare \
      --parent-json "${PARENT_DATA:?PARENT_DATA must be set for compare}" \
      --children-json "${CHILDREN_DATA:?CHILDREN_DATA must be set for compare}"
    ;;
  *)
    echo "::error::Unsupported DNS delegation operation: ${OPERATION:-<empty>}" >&2
    exit 1
    ;;
esac
