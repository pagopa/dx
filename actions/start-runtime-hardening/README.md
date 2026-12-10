# Start Runtime Hardening

Enables CargoWall egress blocking for the subsequent steps of a job. Use it
once per job, before the workload:

```yaml
steps:
  - name: Start runtime hardening
    uses: pagopa/dx/actions/start-runtime-hardening@main

  # Checkout, build and test steps go here.
```

`allowed-domains` is an optional newline-separated allowlist. It replaces the
default list in `action.yaml`; include GitHub and the domains required by your
workload. To retain the defaults and add workload-specific domains, use
`additional-allowed-domains`. Entries also match their subdomains and a leading
`*.` is removed. Blocked connections appear in the CargoWall job summary. An
incomplete list can make the job fail.

CargoWall runs in `enforce` mode with `offline: true`, so it does not contact
the CodeCargo API, and fails the job if it cannot start (`fail-on-unsupported`,
`api-failure-mode: fail`). It needs a runner with eBPF support (`CAP_BPF`,
`CAP_NET_ADMIN`); it was verified on GitHub-hosted `ubuntu-24.04` and
`ubuntu-26.04`, not on container jobs or self-hosted runners.

By default sudo remains enabled, because Docker and some installers need it, and
privileged code can bypass network filtering. Set `sudo-lockdown: "true"` in jobs
that need neither sudo nor Docker to remove it.
