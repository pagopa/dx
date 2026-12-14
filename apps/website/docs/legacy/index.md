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

The replacements in this guide are Gen1 workflows, compatible with Turborepo
and Changesets. Migrating to Nx is not required to leave a legacy workflow. If
your repository already uses Nx, see the Gen2 workflows in
[DX Workflows](../pipelines/index.md).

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

| Legacy workflow                                                                                                                 | Replacement                                                                                                             | What changes for the caller                                                                                                                                                                                                                                                                                                                                                                                                       | Documentation                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [`web_app_deploy.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/web_app_deploy.yaml)                           | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) | Replace `uses`. Remove `use_staging_slot` and, if present, `auto_deploy_to_staging`. Keep `workspace_name`, `environment`, `resource_group_name`, and `web_app_name`. Set `disable_auto_staging_deploy: true` until auto-approval is configured. Give the job `contents: read`, `id-token: write`, and `attestations: write` permissions.                                                                                         | [Deploy Azure App Service](../azure/application-deployment/release-azure-appsvc.md) |
| [`function_app_deploy.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/function_app_deploy.yaml)                 | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) | Apply the same changes as `web_app_deploy.yaml`, and rename `function_app_name` to `web_app_name`.                                                                                                                                                                                                                                                                                                                                | [Deploy Azure App Service](../azure/application-deployment/release-azure-appsvc.md) |
| [`legacy_deploy_pipelines.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_deploy_pipelines.yaml)         | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) | Replace `uses`. Rename `app_name` to `web_app_name`, add `workspace_name`, and remove `health_check_path` and `use_staging_slot`. The target workflow expects a Turborepo workspace with a `build` script and the environment bootstrap. If the repository is not a monorepo yet, plan the workspace migration first.                                                                                                             | [Deploy Azure App Service](../azure/application-deployment/release-azure-appsvc.md) |
| [`legacy_code_review.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_code_review.yaml)                   | [`js_code_review.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/js_code_review.yaml)                   | Replace `uses`. Define a `code-review` script in the root `package.json` (for example `turbo run typecheck lint:check format:check test:coverage`) in place of the fixed `build`, `lint`, `lint-api`, `generate`, and `test:coverage` steps. Keep `secrets: inherit` if you use Codecov. DX workflows require pnpm; convert the repository first if it still uses Yarn or npm.                                                    | [Reviewing TypeScript Code](../typescript/code-review.md)                           |
| [`legacy_publish_sdk.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/legacy_publish_sdk.yaml)                   | No direct replacement                                                                                                   | Remove the caller if SDK publishing is no longer used. If you publish with Changesets, move to [`release-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-v1.yaml): add `.changeset/config.json`, define root `version` and `release` scripts, and pass `secrets.github-token`. Otherwise keep a repository-local workflow; the shared workflow does not accept the legacy inputs.                      | [Release with Changesets](../pipelines/release.md)                                  |
| [`release-terraform-legacy-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-terraform-legacy-v1.yaml) | [`infra_apply.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/infra_apply.yaml)                         | Replace `uses`. Use `base_path` instead of `dir` and `environment` instead of `azure_environment`. Move Terraform projects to `<base_path>/<environment>` and remove the `terraform.sh`/`env/<azure_environment>` layout and `ARTIFACT_ENC_KEY`. Set `use_private_agent: true` if you relied on the legacy default (`infra_apply` defaults to `false`). Use `override_github_environment` if the GitHub environment name differs. | [Deploying Infrastructure Changes](../terraform/infra-apply.md)                     |

## Codemods

Some migrations are automated through DX CLI codemods. Run them on a clean
working tree and review the diff before committing:

```bash
npx @pagopa/dx-cli codemod list
npx @pagopa/dx-cli codemod apply use-azure-appsvc
npx @pagopa/dx-cli codemod apply use-pnpm
```

`use-azure-appsvc` rewrites callers of `web_app_deploy.yaml` and
`function_app_deploy.yaml` to `release-azure-appsvc-v1.yaml`, including the input
and permission changes above. `use-pnpm` converts a Yarn or npm repository to
pnpm and updates its workflow references.

The command reference, the full codemod list, and safety notes are in the
[DX CLI documentation](../dx-cli/usage.md). The pnpm migration steps are also
described in the [announcement blog post](https://dx.pagopa.it/blog/migrating-to-pnpm/).

## Workflows that remain supported

Gen1 workflows remain supported for repositories that use Turborepo or
Changesets. This includes `js_code_review`, `infra_plan`, `infra_apply`,
`release-azure-appsvc-v1`, `release-azure-containerapp-v1`,
`release-terraform-bootstrapper-v1`, `release-v1`, and the specialist workflows
(TLS certificates, drift detection, OpEx dashboards, and Azure Static Web Apps).

## Next generation (Gen2) workflows

The next generation of DX workflows requires an Nx workspace. You do not need to
migrate to Gen2 now: stay on Gen1 until your team decides to move the repository
to Nx. These are the Gen2 workflows, for reference:

- [`validate-v2.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/validate-v2.yaml) - validation, code review, and static analysis
- [`release-v2.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-v2.yaml) - release with Nx
- [`release-terraform-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-terraform-v1.yaml) - Terraform apply and bootstrapper
- [`deploy-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/deploy-v1.yaml) - application deployment

Two legacy workflows have no known callers in the `pagopa` organization and are
also being removed: `release-azure-staticassets-v1.yaml` and
`validate-docker-image-v1.yaml`. Contact the DX team if your repository still
references them.
