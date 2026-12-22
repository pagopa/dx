# @pagopa/nx-dx

Nx plugin for PagoPA DX workspaces.

## Installation

`@pagopa/nx-dx` and its `@pagopa/opex-dashboard` dependency are published to
GitHub Packages.

Configure the GitHub Packages scope and token in `.npmrc`:

```ini
@pagopa:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Then install the plugin:

```bash
pnpm add -D @pagopa/nx-dx
```

## Workflow synchronization

This repository registers `@pagopa/nx-dx:workflows` in
`sync.globalGenerators` in `nx.json`. Run `pnpm nx sync` to regenerate the
deployment workflow, including the deployable application choices.
The generated workflow is named `_deploy.yaml`. Synchronization overwrites the
workflow from the template.

## OpEx dashboard synchronization

`@pagopa/nx-dx:opex-dashboard` generates Terraform projects under
`infra/opex/<dashboard>/<env>/` from every `.opex/**/config.yaml`. Register it
next to the workflows generator:

```json
{
  "sync": {
    "globalGenerators": [
      "@pagopa/nx-dx:workflows",
      "@pagopa/nx-dx:opex-dashboard"
    ]
  }
}
```

Run `pnpm nx sync` after changing an OpEx dashboard config. The committed
Terraform output is regenerated, and `pnpm nx sync:check` fails when a config
change has not been synchronized.

## Migrating from legacy OpEx workflows

Repositories deploying dashboards with
`.github/workflows/opex-dashboard-deploy.yaml` or
`actions/opex-dashboard-generate` can move to the Nx Terraform flow:

1. Install `@pagopa/nx-dx`, register `@pagopa/nx-dx:opex-dashboard` in
   `sync.globalGenerators`, and call `release-terraform-v1.yaml` from the
   release workflow with `contents: read`, `actions: read`, `id-token: write`,
   and `packages: read` permissions.
2. Add `terraform` metadata to every `.opex/**/config.yaml`: use
   `terraform.environments` for multi-environment configs, or `prefix` and
   `env_short` for single-environment configs. Keep the existing `backend`
   values so the generated project retains the same state backend and key.
3. Run `pnpm nx sync`, initialize each generated project with
   `pnpm nx run <project>:init`, and commit the generated files together with
   `.terraform.lock.hcl` and `tfmodules.lock.json`.
4. Create `opex-<env>-ci` and `opex-<env>-cd` GitHub environments, with
   reviewers on `-cd` and write access to the Terraform state storage backend
   for the `-ci` identity. Planning locks state and uploads the plan bundle
   there. The standard `azure_github_environment_bootstrap` module grants
   `Storage Blob Data Contributor` on the state scope to `opex_ci`; for Azure
   custom setups grant `Storage Blob Data Contributor` on the state scopes, and
   for AWS grant `s3:PutObject` on the state bucket. Switch the release
   workflow to `release-terraform-v1.yaml`, remove the legacy workflow job
   together with the files it generated under `.opex`, and remove
   `ARTIFACT_ENC_KEY` if the legacy workflow no longer uses it.

The legacy workflow and action keep working until 2027-03-14. Full steps:
[Deploy OpEx Dashboards](https://dx.pagopa.it/docs/pipelines/opex-dashboard#migrating-from-the-legacy-workflow).

## Nx Release for `project.json` projects

Projects without a package manifest can store their release version in
`project.json` under `metadata.version` and use the `@pagopa/nx-dx` version
actions:

```json
{
  "metadata": {
    "version": "1.2.3"
  },
  "release": {
    "version": {
      "currentVersionResolver": "disk",
      "versionActions": "@pagopa/nx-dx/version-actions"
    }
  }
}
```

The version actions read and update only `project.json`; projects using other
manifest formats are unaffected.

## Building

Run `pnpm nx build @pagopa/nx-dx` to build the plugin.

## Running unit tests

Run `pnpm nx test @pagopa/nx-dx` to execute the unit tests via [Vitest](https://vitest.dev/).
