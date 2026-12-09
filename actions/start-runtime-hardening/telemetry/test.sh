#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
falco="$(mktemp)"
events="$(mktemp)"
messages="$(mktemp)"
timeline="$(mktemp)"
trap 'rm -f -- "$falco" "$events" "$messages" "$timeline"' EXIT

cat > "$timeline" <<'EOF'
[
  {"name":"Checkout","start":1767261599,"end":1767261630},
  {"name":"Build","start":1767261630,"end":1767261800},
  {"name":"Parallel worker","start":1767261650,"end":1767261690}
]
EOF

cat > "$falco" <<'EOF'
{"time":"2026-01-01T10:00:00Z","rule":"Sensitive action","priority":"Warning","output":"secret-falco-command","output_fields":{"proc.cmdline":"secret-falco-command"}}
{"time":"2026-01-01T10:01:00.123456789+0000","rule":"Sensitive action","priority":"Warning","output":"secret-second-command"}
{"time":"2026-01-01T11:01:00+0100","rule":"Sensitive action","priority":"Warning"}
{"time":"2026-01-01T10:02:00Z","rule":"Sensitive action","priority":"Critical"}
not-json secret-invalid
EOF

OTEL_EVENT_FILE="$events" GITHUB_JOB=workspace GITHUB_SERVER_URL=https://github.com \
  GITHUB_REPOSITORY=pagopa/dx GITHUB_RUN_ID=42 \
  bash "$script_dir/collect.sh" "$falco" "$timeline"

jq -se '
  length == 4 and
  ([.[] | select(.name == "runtime-hardening.falco" and
                  .attributes["falco.priority"] == "Warning" and
                  (.attributes["cicd.job.step.names"] | fromjson) == ["Build","Parallel worker"]) |
    select(.attributes["falco.rule"] == "Sensitive action" and
           .attributes["falco.count"] == "2" and
           .attributes["security.event.time"] == "2026-01-01T11:01:00+0100" and
           .attributes["cicd.pipeline.run.url.full"] == "https://github.com/pagopa/dx/actions/runs/42" and
           .attributes["cicd.job.id"] == "workspace")] | length) == 1 and
  ([.[] | select(.name == "runtime-hardening.falco" and
                  .attributes["falco.priority"] == "Warning" and
                  (.attributes["cicd.job.step.names"] | fromjson) == ["Checkout"] and
                  .attributes["falco.count"] == "1")] | length) == 1 and
  ([.[] | select(.name == "runtime-hardening.falco" and
                  .attributes["falco.priority"] == "Critical" and
                  .attributes["falco.count"] == "1")] | length) == 1 and
  ([.[] | select(.name == "runtime-hardening.invalid-record")] | length) == 1
' "$events" > /dev/null

if grep -Eq 'secret' "$events"; then
  echo "Sensitive or unparsed data was included in telemetry" >&2
  exit 1
fi

printf '%s\n' '{"time":"not-a-timestamp","rule":"Unmapped","priority":"Warning"}' > "$falco"
: > "$events"
OTEL_EVENT_FILE="$events" bash "$script_dir/collect.sh" "$falco" "$timeline"
jq -se '
  length == 1 and
  all(.[]; (.attributes["cicd.job.step.names"] | fromjson) == [])
' "$events" > /dev/null

: > "$events"
rm -f -- "$falco"
OTEL_EVENT_FILE="$events" RUNNER_TEMP="${TMPDIR:-/tmp}" \
  bash "$script_dir/collect.sh" "$falco" > "$messages"
grep -q 'Falco did not start' "$messages"
if [ -s "$events" ]; then
  echo "Missing logs produced misleading findings" >&2
  exit 1
fi

if OTEL_EVENT_FILE="$events.missing" bash "$script_dir/collect.sh" \
  "$falco" > "$messages"; then
  echo "Missing telemetry session was accepted" >&2
  exit 1
fi
grep -q 'telemetry session is unavailable' "$messages"
