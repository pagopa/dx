#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$SCRIPT_DIR/check-dns-delegations.sh"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

checks=0
failures=0

pass() {
  checks=$((checks + 1))
  printf 'ok - %s\n' "$1"
}

fail() {
  local name="$1"
  local details="${2:-}"
  checks=$((checks + 1))
  failures=$((failures + 1))
  printf 'not ok - %s\n' "$name"
  if [[ -n "$details" ]]; then
    printf '%s\n' "$details" | sed 's/^/# /'
  fi
}

assert_contains() {
  local name="$1"
  local haystack="$2"
  local needle="$3"
  if [[ "$haystack" == *"$needle"* ]]; then
    pass "$name"
  else
    fail "$name" "expected substring: $needle
actual output:
$haystack"
  fi
}

assert_jq() {
  local name="$1"
  local json="$2"
  local filter="$3"
  if printf '%s' "$json" | jq -e "$filter" >/dev/null 2>&1; then
    pass "$name"
  else
    fail "$name" "jq filter failed: $filter
json:
$json"
  fi
}

# 1. Matching name servers, even with different case, order, and trailing dots.
parent_match='{"zone":"dx.pagopa.it","delegations":{"dev":["NS2-05.AZURE-DNS.NET","ns1-05.azure-dns.com."]}}'
children_match='{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com","ns2-05.azure-dns.net."]}}}'
if output="$(bash "$SCRIPT" compare --parent-json "$parent_match" --children-json "$children_match" 2>&1)"; then
  assert_contains "matching delegation succeeds" "$output" "OK: 1 DNS delegation(s) match their child zone name servers"
else
  fail "matching delegation succeeds" "$output"
fi

# 2. Stale parent shard for e2e: this is the takeover shape.
parent_e2e='{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"],"uat":["ns1-01.azure-dns.com"],"e2e":["ns1-01.azure-dns.com"]}}'
children_dev='{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}'
children_uat='{"zone":"dx.pagopa.it","children":{"uat":{"zone":"uat.dx.pagopa.it","exists":true,"nameServers":["ns1-01.azure-dns.com"]},"e2e":{"zone":"e2e.dx.pagopa.it","exists":true,"nameServers":["ns1-09.azure-dns.com"]}}}'
if output="$(bash "$SCRIPT" compare --parent-json "$parent_e2e" --children-json "$children_dev" --children-json "$children_uat" 2>&1)"; then
  fail "mismatched parent shard fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "mismatched parent shard names the child zone" "$output" "ERROR e2e.dx.pagopa.it: parent delegation does not match child zone name servers"
  assert_contains "mismatched parent shard shows parent name servers" "$output" "parent NS: ns1-01.azure-dns.com"
  assert_contains "mismatched parent shard shows child name servers" "$output" "child NS:  ns1-09.azure-dns.com"
fi

# 3. An extra parent delegation with no checked child zone is a failure.
parent_extra='{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"],"uat":["ns1-01.azure-dns.com"],"e2e":["ns1-09.azure-dns.com"],"integration":["ns1-01.azure-dns.com"]}}'
if output="$(bash "$SCRIPT" compare --parent-json "$parent_extra" --children-json "$children_dev" --children-json "$children_uat" 2>&1)"; then
  fail "unchecked parent delegation fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "unchecked parent delegation is reported" "$output" "ERROR integration.dx.pagopa.it: delegated by dx.pagopa.it but no child zone was checked"
fi

# 4. A child zone that exists without a parent delegation is also a failure.
parent_empty='{"zone":"dx.pagopa.it","delegations":{}}'
if output="$(bash "$SCRIPT" compare --parent-json "$parent_empty" --children-json "$children_dev" 2>&1)"; then
  fail "missing parent delegation fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "missing parent delegation is reported" "$output" "ERROR dev.dx.pagopa.it: child DNS zone exists but is not delegated by dx.pagopa.it"
fi

# 5. A parent delegation whose child zone does not exist fails.
if output="$(bash "$SCRIPT" compare \
  --parent-json '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"]}}' \
  --children-json '{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":false,"nameServers":[]}}}' 2>&1)"; then
  fail "missing child zone fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "missing child zone is reported" "$output" "ERROR dev.dx.pagopa.it: child DNS zone was not found in its subscription"
fi

# 6. Duplicate child data across payloads is rejected instead of silently overwritten.
if output="$(bash "$SCRIPT" compare \
  --parent-json "$parent_match" \
  --children-json "$children_match" \
  --children-json "$children_match" 2>&1)"; then
  fail "duplicate child data fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "duplicate child data is reported" "$output" "duplicate child data for dev"
fi

# 7. Payloads for different parent zones cannot be combined.
if output="$(bash "$SCRIPT" compare \
  --parent-json "$parent_match" \
  --children-json '{"zone":"other.pagopa.it","children":{"dev":{"exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}' 2>&1)"; then
  fail "parent zone mismatch fails" "comparison unexpectedly passed:
$output"
else
  assert_contains "parent zone mismatch is reported" "$output" "does not match parent zone dx.pagopa.it"
fi

# 8. Collection against a fake az CLI with raw Azure JSON shapes.
mkdir -p "$TMP_DIR/bin"
cat > "$TMP_DIR/bin/az" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ge 4 && "$1" == "network" && "$2" == "dns" && "$3" == "zone" && "$4" == "list" ]]; then
  printf '%s\n' "$*" >> "$FAKE_AZ_LOG"
  cat "$FAKE_ZONES_FILE"
  exit 0
fi
if [[ $# -ge 5 && "$1" == "network" && "$2" == "dns" && "$3" == "record-set" && "$4" == "ns" && "$5" == "list" ]]; then
  printf '%s\n' "$*" >> "$FAKE_AZ_LOG"
  cat "$FAKE_NS_FILE"
  exit 0
fi
echo "unexpected az invocation: $*" >&2
exit 1
EOF
chmod +x "$TMP_DIR/bin/az"

cat > "$TMP_DIR/zones.json" <<'EOF'
[
  {"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01"},
  {"name":"DEV.dx.pagopa.it","resourceGroup":"dx-d-itn-network-rg-01","nameServers":["NS1-05.AZURE-DNS.COM.","ns2-05.azure-dns.net."]},
  {"name":"uat.dx.pagopa.it","resourceGroup":"dx-u-itn-network-rg-01","nameServers":["ns1-01.azure-dns.com.","ns2-01.azure-dns.net."]}
]
EOF
cat > "$TMP_DIR/ns.json" <<'EOF'
[
  {"name":"@","NSRecords":[{"nsdname":"ns1-07.azure-dns.com."}]},
  {"name":"DEV","NSRecords":[{"nsdname":"NS1-05.AZURE-DNS.COM."},{"nsdname":"ns2-05.azure-dns.net."}]},
  {"name":"uat","NSRecords":[{"nsdname":"ns1-01.azure-dns.com."},{"nsdname":"ns2-01.azure-dns.net."}]},
  {"name":"legacy","NSRecords":[{"nsdname":"ns1-99.azure-dns.com."}]}
]
EOF
: > "$TMP_DIR/az.log"

parent_ok=false
if parent_out="$(PATH="$TMP_DIR/bin:$PATH" \
  FAKE_AZ_LOG="$TMP_DIR/az.log" \
  FAKE_ZONES_FILE="$TMP_DIR/zones.json" \
  FAKE_NS_FILE="$TMP_DIR/ns.json" \
  bash "$SCRIPT" collect-parent --zone 'DX.PAGOPA.IT.' 2>&1)"; then
  parent_ok=true
  pass "collect-parent succeeds with fake az"
  assert_jq "collect-parent normalizes zone and ignores apex NS" "$parent_out" \
    '.zone == "dx.pagopa.it" and (.delegations | has("@") | not)'
  assert_jq "collect-parent normalizes delegation names and name servers" "$parent_out" \
    '.delegations.dev == ["ns1-05.azure-dns.com", "ns2-05.azure-dns.net"]'
  az_log="$(cat "$TMP_DIR/az.log")"
  assert_contains "collect-parent queries the parent record set in its resource group" "$az_log" \
    "list --zone-name dx.pagopa.it --resource-group dx-p-itn-network-rg-01 -o json"
else
  fail "collect-parent succeeds with fake az" "$parent_out"
fi

children_ok=false
if children_out="$(PATH="$TMP_DIR/bin:$PATH" \
  FAKE_AZ_LOG="$TMP_DIR/az.log" \
  FAKE_ZONES_FILE="$TMP_DIR/zones.json" \
  FAKE_NS_FILE="$TMP_DIR/ns.json" \
  bash "$SCRIPT" collect-children --zone dx.pagopa.it --labels dev,uat,missing 2>&1)"; then
  children_ok=true
  pass "collect-children succeeds with fake az"
  assert_jq "collect-children reads existing child zones and normalizes name servers" "$children_out" \
    '.children.dev.exists == true and .children.dev.nameServers == ["ns1-05.azure-dns.com", "ns2-05.azure-dns.net"] and .children.uat.exists == true'
  assert_jq "collect-children marks absent child zones" "$children_out" \
    '.children.missing.zone == "missing.dx.pagopa.it" and .children.missing.exists == false and .children.missing.nameServers == []'
else
  fail "collect-children succeeds with fake az" "$children_out"
fi

if [[ "$parent_ok" == "true" && "$children_ok" == "true" ]]; then
  parent_filtered="$(printf '%s' "$parent_out" | jq -c 'del(.delegations.legacy)')"
  children_filtered="$(printf '%s' "$children_out" | jq -c 'del(.children.missing)')"
  if output="$(bash "$SCRIPT" compare --parent-json "$parent_filtered" --children-json "$children_filtered" 2>&1)"; then
    assert_contains "fake az collection compares successfully" "$output" "OK: 2 DNS delegation(s) match their child zone name servers"
  else
    fail "fake az collection compares successfully" "$output"
  fi

  if output="$(bash "$SCRIPT" compare --parent-json "$parent_out" --children-json "$children_filtered" 2>&1)"; then
    fail "unchecked legacy delegation from fake az fails" "comparison unexpectedly passed:
$output"
  else
    assert_contains "unchecked legacy delegation from fake az is reported" "$output" "ERROR legacy.dx.pagopa.it"
  fi
fi

if output="$(PATH="$TMP_DIR/bin:$PATH" \
  FAKE_AZ_LOG="$TMP_DIR/az.log" \
  FAKE_ZONES_FILE="$TMP_DIR/zones.json" \
  FAKE_NS_FILE="$TMP_DIR/ns.json" \
  bash "$SCRIPT" collect-parent --zone missing.dx.pagopa.it 2>&1)"; then
  fail "collect-parent fails when parent zone is missing" "collection unexpectedly passed:
$output"
else
  assert_contains "collect-parent reports a missing parent zone" "$output" "DNS zone 'missing.dx.pagopa.it' was not found in the current subscription"
fi

if output="$(bash "$SCRIPT" collect-children --zone dx.pagopa.it --labels '../bad' 2>&1)"; then
  fail "collect-children rejects invalid labels" "collection unexpectedly passed:
$output"
else
  assert_contains "collect-children validates labels" "$output" "Invalid child DNS label"
fi

# 9. Composite action adapter reads inputs and writes outputs.
if output="$(OPERATION=invalid bash "$SCRIPT_DIR/action.sh" 2>&1)"; then
  fail "invalid composite action operation should fail"
else
  assert_contains "invalid composite action operation is reported" "$output" "Unsupported DNS delegation operation"
fi

action_output="$TMP_DIR/action-output"
: > "$action_output"
if output="$(PATH="$TMP_DIR/bin:$PATH" \
  FAKE_AZ_LOG="$TMP_DIR/az.log" \
  FAKE_ZONES_FILE="$TMP_DIR/zones.json" \
  FAKE_NS_FILE="$TMP_DIR/ns.json" \
  GITHUB_OUTPUT="$action_output" \
  OPERATION=collect-parent \
  ZONE=dx.pagopa.it \
  bash "$SCRIPT_DIR/action.sh" 2>&1)"; then
  pass "composite action collects parent delegations"
else
  fail "composite action collects parent delegations" "$output"
fi
assert_contains "composite action prints parent payload" "$output" '"delegations"'
action_parent="$(sed -n '/^data<<DNS_DELEGATION_DATA_EOF$/,/^DNS_DELEGATION_DATA_EOF$/p' "$action_output" | sed '1d;$d')"
assert_jq "composite action writes parent data output" "$action_parent" \
  '.zone == "dx.pagopa.it" and (.delegations | length) == 3 and .delegations.dev == ["ns1-05.azure-dns.com", "ns2-05.azure-dns.net"]'

: > "$action_output"
if output="$(PATH="$TMP_DIR/bin:$PATH" \
  FAKE_AZ_LOG="$TMP_DIR/az.log" \
  FAKE_ZONES_FILE="$TMP_DIR/zones.json" \
  FAKE_NS_FILE="$TMP_DIR/ns.json" \
  GITHUB_OUTPUT="$action_output" \
  OPERATION=collect-children \
  ZONE=dx.pagopa.it \
  LABELS=dev,uat \
  bash "$SCRIPT_DIR/action.sh" 2>&1)"; then
  pass "composite action collects child zones"
else
  fail "composite action collects child zones" "$output"
fi
action_children="$(sed -n '/^data<<DNS_DELEGATION_DATA_EOF$/,/^DNS_DELEGATION_DATA_EOF$/p' "$action_output" | sed '1d;$d')"
assert_jq "composite action writes child data output" "$action_children" \
  '(.children | keys | sort) == ["dev", "uat"] and .children.uat.nameServers == ["ns1-01.azure-dns.com", "ns2-01.azure-dns.net"]'

action_parent_filtered="$(printf '%s' "$action_parent" | jq -c 'del(.delegations.legacy)')"
combined_children="$(jq -nc --argjson children "$action_children" '[$children]')"
if output="$(OPERATION=compare \
  PARENT_DATA="$action_parent_filtered" \
  CHILDREN_DATA="$combined_children" \
  bash "$SCRIPT_DIR/action.sh" 2>&1)"; then
  assert_contains "composite action compares an array of child payloads" "$output" \
    "OK: 2 DNS delegation(s) match their child zone name servers"
else
  fail "composite action compares an array of child payloads" "$output"
fi

combined_children_mismatch="$(jq -nc --argjson children "$action_children" \
  '[$children | .children.uat.nameServers = ["ns1-99.azure-dns.com"]]')"
if output="$(OPERATION=compare \
  PARENT_DATA="$action_parent_filtered" \
  CHILDREN_DATA="$combined_children_mismatch" \
  bash "$SCRIPT_DIR/action.sh" 2>&1)"; then
  fail "composite action reports mismatched child name servers" "comparison unexpectedly passed:
$output"
else
  assert_contains "composite action reports mismatched child name servers" "$output" \
    "ERROR uat.dx.pagopa.it: parent delegation does not match child zone name servers"
fi

if [[ "$failures" -gt 0 ]]; then
  printf '\n%s of %s checks failed\n' "$failures" "$checks" >&2
  exit 1
fi

printf '\nAll %s checks passed\n' "$checks"
