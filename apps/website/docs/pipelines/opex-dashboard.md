---
sidebar_position: 6
---

# Deploy OpEx Dashboards

:::danger Deprecated

The `opex-dashboard-deploy.yaml` reusable workflow and the `opex-dashboard-generate` composite action are deprecated and will be removed on **March 14, 2027** (`2027-03-14`). Every run of `opex-dashboard-deploy.yaml` now logs a deprecation warning.

Migrate dashboards to the Terraform/Nx flow described in [Migrating from the legacy workflow](#migrating-from-the-legacy-workflow). The legacy workflow and action keep working until the removal date.

:::

OpEx dashboards are generated from OpenAPI specifications and deployed with Terraform. In the Terraform/Nx flow, `@pagopa/nx-dx` turns each `.opex/**/config.yaml` into one or more Nx Terraform projects under `infra/opex/<dashboard>/<env>/`. `@pagopa/nx-terraform` discovers those projects, and `release-terraform-v1.yaml` deploys them through the `opex-<env>-ci` and `opex-<env>-cd` GitHub environments.

## Prerequisites

- An Nx workspace with Terraform projects managed by `@pagopa/nx-terraform` (see [Nx Terraform Infrastructure Apply](../terraform/infra-apply.md#nx-terraform-infrastructure-apply-with-nx)). The plugin `include` option must cover `infra/opex/**`, for example `["infra/**"]`, and it must use the default unprefixed target names (do not set a non-empty `targetNamePrefix`).
- `@pagopa/nx-dx` installed in the workspace.
- Dashboard configuration files stored under `.opex/**/config.yaml`.
- GitHub environments `opex-<env>-ci` and `opex-<env>-cd` for each environment, configured with cloud credentials. The `-cd` environment should require approvals. The `-ci` identity needs write access to the Terraform state storage backend because planning locks state and uploads the plan bundle there: `Storage Blob Data Contributor` on the state scopes for Azure, or `s3:PutObject` on the state bucket for AWS. `azure_github_environment_bootstrap` grants `Storage Blob Data Contributor` to the `opex_ci` identity on the state scope.
- A repository workflow that calls `release-terraform-v1.yaml` with `id-token: write`, `actions: read`, `contents: read`, and `packages: read` permissions.

## How it works

The `@pagopa/nx-dx:opex-dashboard` sync generator runs `@pagopa/opex-dashboard` for every `.opex/**/config.yaml` and writes Terraform projects under `infra/opex/`.

When you run `pnpm nx sync`:

- New or changed configs update the generated files in place.
- Generated `.tf` and `.tfvars` files carry a header naming the source config path; generated `project.json` files carry a `metadata.generatedBy` marker.
- Files that were generated from a config that no longer exists are removed without destroying deployed Azure resources, while manually maintained files and Terraform local state are left alone. Before deleting a config or environment, follow [Removing a dashboard or environment](#removing-a-dashboard-or-environment).
- Existing unchanged files are not rewritten.

The generated `project.json` sets the project name and passes `-backend-config=backend.tfvars` to `terraform init`. Tags (`terraform`, `env:<env>`) and the `plan` and `apply` targets come from `@pagopa/nx-terraform`.

`pnpm nx sync:check` fails when a dashboard config changes without regenerating and committing its Terraform output. Generated files are committed to the repository.

`release-terraform-v1.yaml` discovers environments from both `infra-<env>-cd` and `opex-<env>-cd`. Projects under `infra/opex/` run `plan:ci` under `opex-<env>-ci` and `apply:ci` under `opex-<env>-cd`. If neither `opex-<env>-ci` nor `opex-<env>-cd` exists, both `validate-v2.yaml` and `release-terraform-v1.yaml` fall back to `infra-<env>-ci` and `infra-<env>-cd`. If only one environment of a required `-ci`/`-cd` pair exists (including a partial `opex-<env>-*` pair), the workflows skip those affected projects and log a warning instead of falling back to `infra-<env>-*` or auto-creating the missing environment.

## Configure a dashboard

Two layouts are supported:

| Config location                       | `terraform` configuration | Generated projects                             |
| ------------------------------------- | ------------------------- | ---------------------------------------------- |
| `.opex/<dashboard>/config.yaml`       | `terraform.environments`  | `infra/opex/<dashboard>/<env>/` per active env |
| `.opex/<dashboard>/<env>/config.yaml` | `prefix`, `env_short`     | `infra/opex/<dashboard>/<env>/`                |

Paths in `oa3_spec` are resolved from the repository root when the generator runs. When `oa3_spec` is an HTTP(S) URL, `pnpm nx sync` downloads the spec at generation time, so `sync` and `sync:check` depend on network availability and the remote content staying stable. Use a repository-relative path to keep sync deterministic and offline.

### Multi-environment configuration

Use `terraform.environments` when one config manages several environments. Only `dev`, `uat`, and `prod` are valid environment keys. Omit an environment key to skip generating it; setting it to `null` or to a value that is not a mapping is rejected.

```yaml
name: My API Dashboard
oa3_spec: openapi/my-service.yaml
location: West Europe
resource_type: app-gateway
data_source: /subscriptions/<subscription-id>/resourceGroups/<resource-group>/providers/Microsoft.Network/applicationGateways/<gateway-name>
action_groups:
  - /subscriptions/<subscription-id>/resourceGroups/<resource-group>/providers/microsoft.insights/actionGroups/<action-group>
terraform:
  environments:
    dev:
      prefix: "io"
      env_short: "d"
      backend:
        resource_group_name: terraform-state-rg
        storage_account_name: tfstate
        container_name: terraform-state
        key: my-api/dev.tfstate
    prod:
      prefix: "io"
      env_short: "p"
      backend:
        resource_group_name: terraform-state-rg
        storage_account_name: tfstate
        container_name: terraform-state
        key: my-api/prod.tfstate
```

With the example above, `.opex/my-api/config.yaml` generates `infra/opex/my-api/dev/` and `infra/opex/my-api/prod/`.

### Single-environment configuration

Use the flat configuration when a config targets one environment. The environment name comes from the directory name directly under `.opex/<dashboard>/` and must be `dev`, `uat`, or `prod`. The `terraform` section is required and must define `prefix` and `env_short`; a flat config without it is rejected.

```yaml
name: My API Dashboard
oa3_spec: openapi/my-service.yaml
location: West Europe
resource_type: app-gateway
data_source: /subscriptions/<subscription-id>/resourceGroups/<resource-group>/providers/Microsoft.Network/applicationGateways/<gateway-name>
action_groups:
  - /subscriptions/<subscription-id>/resourceGroups/<resource-group>/providers/microsoft.insights/actionGroups/<action-group>
terraform:
  prefix: "io"
  env_short: "p"
  backend:
    resource_group_name: terraform-state-rg
    storage_account_name: tfstate
    container_name: terraform-state
    key: my-api.tfstate
```

Stored as `.opex/my-api/prod/config.yaml`, this generates `infra/opex/my-api/prod/`.

## Enable synchronization

Add `@pagopa/nx-dx` to the workspace dev dependencies, then register the generator in `nx.json`. Keep any other global generators already listed.

```json
{
  "sync": {
    "globalGenerators": ["@pagopa/nx-dx:opex-dashboard"]
  }
}
```

Run the generator and commit the result:

```bash
pnpm nx sync
git status
```

For a config at `.opex/my-api/prod/config.yaml`, the generated project looks like this:

```text
infra/opex/my-api/prod/
├── backend.tfvars
├── main.tf
├── opex.tf
├── project.json
├── terraform.tfvars
└── variables.tf
```

`main.tf`, `variables.tf`, `opex.tf`, `backend.tfvars`, and `terraform.tfvars` are generated from the dashboard config. Edit the config and run `pnpm nx sync` again instead of editing them by hand. `project.json` is generated as well. Commit the config and the generated project together.

After generating a new project, initialize it locally with `pnpm nx run <project>:init` and commit the resulting `.terraform.lock.hcl` and `tfmodules.lock.json`. CI plans run `init:ci` with a frozen lockfile and fail if either lock file is missing or out of date.

CI runs `pnpm nx sync:check` and fails when the committed output is out of date.

## Deploy with the Nx Terraform workflow

Call `release-terraform-v1.yaml` from the repository release workflow. The workflow uses the `opex-<env>-ci` environment for planning and `opex-<env>-cd` for applying.

```yaml
jobs:
  release:
    permissions:
      contents: read
      actions: read
      id-token: write
      packages: read
    uses: pagopa/dx/.github/workflows/release-terraform-v1.yaml@main
    secrets: inherit
```

Changes under `infra/opex/` are detected as affected Terraform projects. Planning runs `plan:ci` under `opex-<env>-ci`; after approval, applying runs `apply:ci` under `opex-<env>-cd`. Environment discovery and the plan/apply flow are described in [Nx Terraform Infrastructure Apply](../terraform/infra-apply.md#nx-terraform-infrastructure-apply-with-nx).

To check that a generated project is visible to Nx for an environment:

```bash
pnpm nx show projects --type=app --projects=tag:terraform --exclude="!tag:env:<env>"
```

## Removing a dashboard or environment

:::warning

Deleting a dashboard config (or removing an environment entry from `terraform.environments`) and running `pnpm nx sync` deletes the generated Terraform project before `release-terraform-v1.yaml` can plan a destroy. Any dashboard and alerts already deployed to Azure remain active without a managing Terraform project.

:::

Always destroy the deployed resources from the existing project before deleting its config:

1. Initialize the existing project (`pnpm nx run <project>:init`, or run `terraform init -backend-config=backend.tfvars` in `infra/opex/<dashboard>/<env>/`) and run `terraform destroy` with the target environment credentials so the dashboard and alerts are removed from Azure and the state is clean.
2. Delete `.opex/<dashboard>/<env>/config.yaml`, or remove the environment entry from `terraform.environments` in `.opex/<dashboard>/config.yaml`.
3. Run `pnpm nx sync` to delete the generated Terraform files under `infra/opex/<dashboard>/<env>/`, remove any remaining lockfiles (`.terraform.lock.hcl`, `tfmodules.lock.json`) and empty directories, and commit the changes.

## Migrating from the legacy workflow

Follow these steps to move an existing repository from `opex-dashboard-deploy.yaml` to the Terraform/Nx flow:

1. Prepare the repository for Nx Terraform releases. If it does not use `@pagopa/nx-terraform` and `release-terraform-v1.yaml` yet, set them up following [Nx Terraform Infrastructure Apply](../terraform/infra-apply.md#nx-terraform-infrastructure-apply-with-nx), then install `@pagopa/nx-dx`.
2. Register `@pagopa/nx-dx:opex-dashboard` in `nx.json` under `sync.globalGenerators`, keeping existing generators.
3. Update every dashboard config under `.opex/**/config.yaml`. Add a `terraform` section if it is missing: use `terraform.environments` for multi-environment configs at `.opex/<dashboard>/config.yaml`, or `prefix` and `env_short` for single-environment configs at `.opex/<dashboard>/<env>/config.yaml`. Make sure fields match the dashboard schema, for example `name` rather than `dashboard_name`. If the legacy directory has a `backend.tfvars`, copy its backend settings into `terraform.backend` so the generated project keeps the same state backend and key.
4. Run `pnpm nx sync`. The generator writes the Terraform projects under `infra/opex/<dashboard>/<env>/`. Review the diff, including `project.json`, and commit the config with the generated files.
5. Initialize each generated project locally with `pnpm nx run <project>:init` and commit the resulting `.terraform.lock.hcl` and `tfmodules.lock.json`. CI plans run `init:ci` with a frozen lockfile and fail if either lock file is missing or out of date.
6. Run `pnpm nx sync:check` to confirm the workspace is aligned.
7. Remove the Terraform files generated by the legacy workflow from the `.opex` directories (`main.tf`, `variables.tf`, `opex.tf`, `backend.tfvars`, `terraform.tfvars`, and any generated `env/<env>/` files). Keep `config.yaml` and any manually maintained files. The Terraform output now lives under `infra/opex/`.
8. Confirm the `opex-<env>-ci` and `opex-<env>-cd` GitHub environments exist for every environment used by the dashboards, with credentials and approval rules on `-cd`. Verify that the `-ci` identity can write to the Terraform state storage backend, because the workflow locks state during planning and uploads the plan bundle there. The standard `azure_github_environment_bootstrap` module grants `Storage Blob Data Contributor` on the state scope to `opex_ci`; custom or legacy setups may need `Storage Blob Data Contributor` on the state scopes for Azure or `s3:PutObject` on the state bucket for AWS. `ARTIFACT_ENC_KEY` is only used by the legacy workflow and can be removed once it is retired.
9. Remove the job that calls `opex-dashboard-deploy.yaml` and its `.opex/**/config.yaml` push trigger, then delete the legacy workflow file if nothing else uses it. Changes to `.opex/**/config.yaml` now change the generated files under `infra/opex/`, which the release workflow deploys. Keep the existing Terraform backend and state key: moving the working directory does not change the backend identity, so the Nx project continues to own the same resources. Stop the legacy workflow before the first Nx release so the two flows never write to the same state, and do not delete the state key. If you switch to a different backend or key, migrate the existing state with `terraform init -migrate-state` before retiring the old state.
10. Verify the result by changing a dashboard config, running `pnpm nx sync`, and checking that the generated diff appears under `infra/opex/`. Confirm `pnpm nx show projects --type=app --projects=tag:terraform --exclude="!tag:env:<env>"` lists the dashboard project, and that a release run touching `infra/opex/` plans in `opex-<env>-ci` and applies in `opex-<env>-cd`.
