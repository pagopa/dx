# DNS Delegation Check

Verify that the NS delegations in a parent Azure DNS zone point to the same
name servers as the delegated child zones.

## What parent and child mean

A **parent zone** holds NS record sets that delegate subdomains and list the
name servers expected to serve them. For example, `dx.pagopa.it` contains an NS
record set named `dev` whose values are the expected name servers for
`dev.dx.pagopa.it`.

Each delegation has a **label**: the relative name in the parent zone (`dev`).
The corresponding **child zone** is that label plus the parent zone
(`dev.dx.pagopa.it`). The child zone has its own NS record set, and those name
servers should match the parent's delegation.

The action collects the parent delegations and the child zone name servers,
then compares the two sides.

## Operations

- `collect-parent` reads all non-apex NS record sets from a zone and returns
  the parent zone with its delegations, keyed by label. It requires `zone` to
  name the parent zone.
- `collect-children` looks up the child zone for each label, as
  `<label>.<zone>`, and records whether the child zone exists and which name
  servers it has. It requires `zone` to name the parent zone and `labels` to
  list child labels. Missing child zones are reported with `exists: false`.
- `compare` takes one `collect-parent` output and an array of
  `collect-children` outputs, then checks that each parent delegation matches
  the corresponding child zone.

## Requirements

- Azure CLI on the runner.
- For `collect-parent` and `collect-children`, an Azure CLI login that can read
  DNS zones and NS record sets in the current subscription.

The collection operations only read Azure DNS data. Jobs that use the local
action path, as DX's scheduled `DNS Delegation Check` workflow does, still need
to check out the repository so the runner can load `dist/main.cjs`.

## Usage

Collection operations return compact JSON in the `data` output, scoped to the
current Azure subscription. The examples use `dx.pagopa.it` as the parent zone
and `dev`/`uat`/`e2e`/`integration` as child labels, so the child zones are
`dev.dx.pagopa.it`, `uat.dx.pagopa.it`, `e2e.dx.pagopa.it`, and
`integration.dx.pagopa.it`.

```yaml
- name: Collect parent DNS delegations
  id: parent
  uses: pagopa/dx/actions/dns-delegation-check@main
  with:
    operation: collect-parent
    zone: dx.pagopa.it

- name: Collect UAT child zones
  id: uat
  uses: pagopa/dx/actions/dns-delegation-check@main
  with:
    operation: collect-children
    zone: dx.pagopa.it
    labels: uat,e2e,integration
```

Run each collection operation under the Azure login for the subscription that
contains those zones. `collect-children` fails on invalid or duplicate labels.

Combine the collected payloads with `compare` in a job that does not need Azure
authentication:

```yaml
- name: Compare DNS delegations
  uses: pagopa/dx/actions/dns-delegation-check@main
  with:
    operation: compare
    parent-data: ${{ needs.parent.outputs.data }}
    children-data: |
      [
        ${{ needs.dev.outputs.data }},
        ${{ needs.uat.outputs.data }}
      ]
```

`compare` expects `parent-data` from `collect-parent` and `children-data` as a
JSON array of `collect-children` outputs. It fails when:

- a parent delegation has no checked child zone;
- a child zone exists but the parent does not delegate its label;
- the parent delegation and child zone name server sets differ;
- an existing child zone has no name servers;
- a child zone does not exist in its subscription.

Matching normalizes case, ordering, and trailing dots for zones, labels, and
name servers.

DX runs this check from the `DNS Delegation Check` workflow on a schedule and
on demand. It collects delegations from parent zone `dx.pagopa.it` and child
zones `dev`, `uat`, `e2e`, and `integration`, then compares them. Failed runs
notify Slack for both scheduled and manual runs.

## Tests

```bash
pnpm nx test dns-delegation-check
```
