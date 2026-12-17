#!/bin/bash
set -euo pipefail

case "$(basename "$0")" in
  az)
    [[ "$*" == "account get-access-token --resource https://containerregistry.azure.net --query [[accessToken, tenant]] --output tsv --only-show-errors" ]] || exit 1
    printf 'dummy-entra-token\tdummy-tenant\n'
    exit
    ;;
  curl)
    [[ "$*" == *"service=$ACR_LOGIN_SERVER --data-urlencode tenant=dummy-tenant"* ]] || exit 1
    [[ "$*" == *"access_token@- https://$ACR_LOGIN_SERVER/oauth2/exchange" ]] || exit 1
    [[ "$(cat)" == dummy-entra-token ]] || exit 1
    [[ "${FAIL_EXCHANGE:-false}" == false ]] || exit 1
    printf '{"refresh_token":"dummy-refresh-token"}'
    exit
    ;;
  docker)
    [[ "$*" == "login $ACR_LOGIN_SERVER --username 00000000-0000-0000-0000-000000000000 --password-stdin" ]] || exit 1
    [[ "$(cat)" == dummy-refresh-token ]] || exit 1
    printf '%s\n' "$ACR_LOGIN_SERVER" >> "$DOCKER_LOG"
    exit
    ;;
esac

action_dir="$(cd "$(dirname "$0")" && pwd)"
test_dir="$(mktemp -d)"
export GITHUB_OUTPUT="$test_dir/output" DOCKER_LOG="$test_dir/docker-log"
trap 'rm -f "$GITHUB_OUTPUT" "$DOCKER_LOG" "$test_dir/az" "$test_dir/curl" "$test_dir/docker"; rmdir "$test_dir"' EXIT

assert_registry() {
  local registry="$1" push="$2" expected="$3" image_name="${4:-team/app}"
  : > "$GITHUB_OUTPUT"
  REGISTRY_CHOICE="$registry" PUSH_TO_REGISTRY="$push" IMAGE_NAME="$image_name" \
    bash "$action_dir/set-registry-url.sh"
  [[ "$(cat "$GITHUB_OUTPUT")" == "$(printf 'registry_url=%s\nimage_uri=%s/team/app' "$expected" "$expected")" ]]
}

export ACR_LOGIN_SERVER=registry-abc123.azurecr.io ECR_REGISTRY=123456789012.dkr.ecr.eu-south-1.amazonaws.com
assert_registry acr true "$ACR_LOGIN_SERVER" Team/App
assert_registry acr false "$ACR_LOGIN_SERVER"
ACR_LOGIN_SERVER=registry.azurecr.io assert_registry acr false registry.azurecr.io
assert_registry ghcr true ghcr.io
assert_registry ecr false ghcr.io
assert_registry ecr true "$ECR_REGISTRY"

for invalid in '' https://myregistry.azurecr.io myregistry.azurecr.io/path example.com; do
  if ACR_LOGIN_SERVER="$invalid" REGISTRY_CHOICE=acr bash "$action_dir/set-registry-url.sh"; then
    echo "Expected invalid ACR login server to fail." >&2
    exit 1
  fi
done
if IMAGE_NAME=$'team/app\nregistry_url=example.com' REGISTRY_CHOICE=acr bash "$action_dir/set-registry-url.sh"; then
  echo "Expected invalid ACR image name to fail." >&2
  exit 1
fi

for tool in az curl docker; do
  ln -s "$action_dir/test.sh" "$test_dir/$tool"
done
export PATH="$test_dir:$PATH"
bash "$action_dir/login-acr.sh"
[[ "$(cat "$DOCKER_LOG")" == "$ACR_LOGIN_SERVER" ]]
: > "$DOCKER_LOG"
if FAIL_EXCHANGE=true bash "$action_dir/login-acr.sh"; then
  echo "Expected failed ACR token exchange to fail login." >&2
  exit 1
fi
[[ ! -s "$DOCKER_LOG" ]]

printf 'Docker registry tests passed.\n'
