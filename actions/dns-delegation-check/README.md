# DNS Delegation Check

Collect Azure DNS delegation data and compare parent NS record sets with the
name servers returned by their child zones.

## Requirements

- Azure CLI on the runner.
- For `collect-parent` and `collect-children`, an Azure CLI login that can read
  DNS zones and NS record sets in the current subscription.

The collection operations only read Azure DNS data. Jobs that use the local
action path, as DX's scheduled Drift Detection workflow does, still need to
check out the repository so the runner can load `dist/main.cjs`.

## Usage

Collection operations return compact JSON in the `data` output, scoped to the
current Azure subscription:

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
    labels: uat,e2e
```

Run each collection operation under the Azure login for the subscription that
contains those zones. `collect-children` reports missing child zones and fails
on invalid or duplicate labels.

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

`compare` expects `children-data` to be a JSON array of `collect-children`
outputs and fails when a delegated child is missing, a child zone has no parent
delegation, name server sets differ, a parent delegation was not checked, or a
child zone has no name servers. Matching normalizes case, ordering, and trailing
dots for zones, labels, and name servers.

DX runs this check from the scheduled `Drift Detection` workflow for the parent
`dx.pagopa.it` zone and its `dev`, `uat`, and `e2e` children.

## Tests

```bash
pnpm nx test dns-delegation-check
```
