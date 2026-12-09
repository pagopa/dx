# Start Runtime Hardening

Starts Falco in live mode and enables CargoWall egress blocking for subsequent
steps. Use it once per job, before the workload, and pair it with
[`stop-runtime-hardening`](../stop-runtime-hardening/README.md) using
`if: always()`:

```yaml
permissions:
  contents: read
  actions: read

steps:
  - name: Start runtime hardening
    uses: pagopa/dx/actions/start-runtime-hardening@main

  # Checkout, build and test steps go here.

  - name: Stop runtime hardening
    if: always()
    uses: pagopa/dx/actions/stop-runtime-hardening@main
```

The action waits for Falco's capture readiness before starting the workload
and fails if the monitor exits or does not become ready.

`allowed-domains` is an optional newline-separated allowlist. It replaces the
default list in `action.yaml`; include the domains required by your workload,
GitHub, and Falco's report dependencies (`pypi.org` and
`files.pythonhosted.org`). To retain the defaults and add workload-specific
domains, use `additional-allowed-domains`. Entries also match their subdomains and a leading `*.` is removed. Blocked
connections appear in the CargoWall job summary. An incomplete list can make the job fail.

The action initializes `setup-telemetry` unless the job already has a
telemetry session. Its collector queues sanitized Falco findings for the
telemetry action's post step. Falco findings are grouped per job by rule and
priority; each event contains the count and the last observed timestamp. Events
include the workflow run URL and possible step names, inferred from event and
GitHub Actions step timestamps. Falco events are also grouped by the matching
set of steps. Concurrent steps or timestamps rounded to seconds can make
attribution ambiguous. Step correlation requires `actions: read`; failures are
reported as warnings and events remain available without step attribution.
Generated `Run ...` names and names containing path-like or shell characters
are omitted. Other step names are exported as displayed by GitHub; do not put
sensitive information in step names. Command lines, filenames, raw output and
executable paths from findings are not exported. CargoWall network events are
not exported. An existing telemetry session must remain available until the
post phase; in particular, a later checkout must not remove its event file.

The default telemetry connection string uses
`italynorth-0.in.applicationinsights.azure.com`, included in the default
allowlist. If overriding the allowlist or connection string, allow the actual
Application Insights ingestion endpoint. Telemetry is best effort; collection
errors are reported as warnings.

CargoWall runs in `enforce` mode with `offline: true`, so it does not contact
the CodeCargo API, and fails the job if it cannot start (`fail-on-unsupported`,
`api-failure-mode: fail`). It needs a runner with eBPF support (`CAP_BPF`,
`CAP_NET_ADMIN`); it was verified on GitHub-hosted `ubuntu-24.04` and
`ubuntu-26.04`, not on container jobs or self-hosted runners. Sudo remains
enabled (`sudo-lockdown: false`) for Docker and Falco, so privileged code can
bypass network filtering. Falco findings are reported in the job summary, not
as PR comments.
