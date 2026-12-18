#!/bin/bash

# Exercise login.sh with a stubbed Azure CLI.
set -euo pipefail

action_dir="$(cd "$(dirname "$0")" && pwd)"
test_dir="$(mktemp -d)"
trap 'rm -rf "$test_dir"' EXIT

cat > "$test_dir/az" <<'STUB'
#!/bin/bash
echo "$*" >> "$AZ_LOG"
STUB
chmod +x "$test_dir/az"

run_login() {
  : > "$test_dir/az.log"
  env -i PATH="$test_dir:/usr/bin:/bin" AZ_LOG="$test_dir/az.log" \
    LOGIN_SERVERS="$1" /bin/bash "$action_dir/login.sh"
}

run_login $'payments-abc123.azurecr.io\nshared.azurecr.io'
expected=$'acr login --name payments-abc123.azurecr.io --only-show-errors\nacr login --name shared.azurecr.io --only-show-errors'
if [ "$(cat "$test_dir/az.log")" != "$expected" ]; then
  echo "Unexpected az calls:" >&2
  cat "$test_dir/az.log" >&2
  exit 1
fi

for invalid in "" "ghcr.io" "Payments.azurecr.io" "evil.azurecr.io.example.com"; do
  if run_login "$invalid" 2>/dev/null; then
    echo "Expected '$invalid' to be rejected." >&2
    exit 1
  fi
  if [ -s "$test_dir/az.log" ]; then
    echo "az must not run for invalid input '$invalid'." >&2
    exit 1
  fi
done

echo "acr-login tests passed"
