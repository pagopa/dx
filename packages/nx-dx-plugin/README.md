# @pagopa/nx-dx

Nx plugin for PagoPA DX workspaces.

## Installation

`@pagopa/nx-dx` is published to GitHub Packages and depends on
`@pagopa/opex-dashboard`, which is published to npmjs. With pnpm 12+, install it
through the `gh:` registry prefix without mapping the `@pagopa` scope to GitHub
Packages, so `@pagopa/opex-dashboard` resolves from the default npmjs registry:

```bash
pnpm add -D @pagopa/nx-dx@gh:latest
```

Configure the GitHub Packages token in `.npmrc`:

```ini
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Consumers that route the whole `@pagopa` scope to GitHub Packages, such as npm
or Yarn setups using `@pagopa:registry=https://npm.pkg.github.com`, cannot
resolve the transitive `@pagopa/opex-dashboard` dependency until that package is
also available from GitHub Packages.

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
