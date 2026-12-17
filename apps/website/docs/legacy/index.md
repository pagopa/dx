---
sidebar_position: 110
---

# Migrating from Legacy Workflows

If your repository still calls one of the legacy workflows listed below, update
the caller now. We are removing these workflows from the `main` branch of
`pagopa/dx`.

:::warning[Legacy workflows are being removed]

You can copy a legacy workflow file into your own repository if you need more
time, but we advise against it: a copy stops receiving fixes and still calls
shared DX actions. Updating the caller is the safer path.

Calling a workflow with a full commit SHA (`@<commit-sha>`) still resolves the
file from that commit after the workflow is removed from `main`. References to
`@main` stop working as soon as the file is removed. Pinning is only a temporary
stopgap, because the legacy workflow may call other DX actions that continue to
change.

:::

Many migrations take a quick edit to the caller: replace the `uses:` reference
and update the inputs listed in the migration table. `use-azure-appsvc`
automates the App Service changes, and `use-pnpm` converts npm or Yarn
repositories to pnpm. `legacy_deploy_pipelines.yaml` and
`release-terraform-legacy-v1.yaml` can need larger workspace or layout changes,
and `legacy_publish_sdk.yaml` has no direct replacement.

Automatic deployment approval is no longer supported. App Service and Function
App migrations rely on required reviewers configured on the
`${environment}-cd` GitHub environment, and the legacy
`auto_deploy_to_staging` and `disable_auto_staging_deploy` inputs should be
removed.

The replacement workflows in this guide work with Turborepo and Changesets.
Migrating to Nx is not required to leave a legacy workflow: stay on these
workflows until your team decides to move the repository to Nx. Nx workflows
are documented in [DX Workflows](../pipelines/index.md) and on their dedicated
pages.

## npm and Yarn are deprecated

DX workflows only support pnpm. Starting January 16, 2026, npm and Yarn are no
longer supported, so migrate the repository before updating its workflow
callers. The `use-pnpm` codemod converts the lockfile and `packageManager`
field, rewrites workspace configuration, and updates DX workflow references. See
the [DX CLI documentation](../dx-cli/usage.md) for the codemod commands and the
[pnpm announcement](https://dx.pagopa.it/blog/migrating-to-pnpm/) for the manual
steps and known limitations.

## Find the legacy workflows in your repository

Run this command from the repository root:

```bash
grep -rnE "legacy_deploy_pipelines|legacy_code_review|legacy_publish_sdk|web_app_deploy|function_app_deploy|release-terraform-legacy-v1" .github/workflows
```

Every match is a workflow caller to update.

## Migration table

| Legacy workflow                                                                                                                 | Replacement                                                                                                             | What changes for the caller                                                                                                                                                                                                                                                                                                                                                                                                       | Documentation                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [`web_app_deploy.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/web_app_deploy.yaml)                           | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) | Migrate the caller to `release-azure-appsvc-v1.yaml` using the [Migration Guide](../azure/application-deployment/release-azure-appsvc.md#migration-guide). Give the job `contents: read`, `id-token: write`, and `attestations: write` permissions.                                                                                                                                                                               | [Deploy Azure App Service: Migration Guide](../azure/application-deployment/release-azure-appsvc.md#migration-guide) |
| [`function_app_deploy.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/function_app_deploy.yaml)                 | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) | Both this workflow and `web_app_deploy.yaml` must migrate to `release-azure-appsvc-v1.yaml`. Follow the same [Migration Guide](../azure/application-deployment/release-azure-appsvc.md#migration-guide) and grant the same job permissions.                                                                                                                                                                                       | [Deploy Azure App Service: Migration Guide](../azure/application-deployment/release-azure-appsvc.md#migration-guide) |
| [`legacy_deploy_pipelines.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_deploy_pipelines.yaml)         | No direct replacement                                                                                                   | There is no direct replacement or supported migration path. Remove the caller if it is no longer needed, or find an alternative workflow on your own; see [DX Workflows](../pipelines/index.md).                                                                                                                                                                                                                                  | [DX Workflows](../pipelines/index.md)                                                                                |
| [`legacy_code_review.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_code_review.yaml)                   | [`js_code_review.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/js_code_review.yaml)                   | Replace `uses`. Define a `code-review` script in the root `package.json` (for example `turbo run typecheck lint:check format:check test:coverage`) in place of the fixed `build`, `lint`, `lint-api`, `generate`, and `test:coverage` steps. Keep `secrets: inherit` if you use Codecov. DX workflows require pnpm; convert the repository first if it still uses Yarn or npm.                                                    | [Reviewing TypeScript Code](../typescript/code-review.md)                                                            |
| [`legacy_publish_sdk.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_publish_sdk.yaml)                   | No direct replacement                                                                                                   | There is no direct replacement or supported migration path. Remove the caller if SDK publishing is no longer used, or find an alternative workflow on your own; see [DX Workflows](../pipelines/index.md).                                                                                                                                                                                                                        | [DX Workflows](../pipelines/index.md)                                                                                |
| [`release-terraform-legacy-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-terraform-legacy-v1.yaml) | [`infra_apply.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/infra_apply.yaml)                         | Replace `uses`. Use `base_path` instead of `dir` and `environment` instead of `azure_environment`. Move Terraform projects to `<base_path>/<environment>` and remove the `terraform.sh`/`env/<azure_environment>` layout and `ARTIFACT_ENC_KEY`. Set `use_private_agent: true` if you relied on the legacy default (`infra_apply` defaults to `false`). Use `override_github_environment` if the GitHub environment name differs. | [Deploying Infrastructure Changes](../terraform/infra-apply.md)                                                      |

## Codemods

Some migrations are automated through DX CLI codemods. Run them on a clean
working tree and review the diff before committing:

```bash
npx @pagopa/dx-cli codemod list
npx @pagopa/dx-cli codemod apply use-azure-appsvc
npx @pagopa/dx-cli codemod apply use-pnpm
```

`use-azure-appsvc` only rewrites callers of `web_app_deploy.yaml` and
`function_app_deploy.yaml` to `release-azure-appsvc-v1.yaml`. It removes
`use_staging_slot` and `auto_deploy_to_staging`, renames `function_app_name` to
`web_app_name`, and adds the required job permissions. It does not remove
`disable_auto_staging_deploy`, configure environment reviewers, or migrate
`legacy_` workflows.

`use-pnpm` converts a Yarn or npm repository to pnpm, imports the existing
lockfile, rewrites workspace configuration, and updates workflow references. It
updates `js_code_review.yaml` callers and rewrites App Service callers to
`release-azure-appsvc-v1.yaml`. It does not migrate `legacy_` workflows or
`release-terraform-legacy-v1.yaml`.

The command reference, the full codemod list, and safety notes are in the
[DX CLI documentation](../dx-cli/usage.md). The pnpm migration steps are also
described in the [announcement blog post](https://dx.pagopa.it/blog/migrating-to-pnpm/).

## Workflows that remain supported

The workflows below remain supported for repositories that use Turborepo or
Changesets. This includes `js_code_review`, `infra_plan`, `infra_apply`,
`release-azure-appsvc-v1`, `release-azure-containerapp-v1`,
`release-terraform-bootstrapper-v1`, `release-v1`, and the specialist workflows
(TLS certificates, drift detection, OpEx dashboards, and Azure Static Web Apps).

Two legacy workflows have no known callers in the `pagopa` organization and are
also being removed: `release-azure-staticassets-v1.yaml` and
`validate-docker-image-v1.yaml`. Contact the DX team if your repository still
references them.
