# @pagopa/nx-dx

Nx plugin for PagoPA DX workspaces.

## Installation

`@pagopa/nx-dx` is published to GitHub Packages. Its `@pagopa/opex-dashboard`
dependency is published to both GitHub Packages and npmjs, so installs work
whether `@pagopa` resolves from GitHub Packages or npmjs.

Configure the GitHub Packages scope and token in `.npmrc`:

```ini
@pagopa:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Then install the plugin:

```bash
pnpm add -D @pagopa/nx-dx
```

With pnpm 12+, installing through the `gh:` prefix without mapping the `@pagopa`
scope also works because `@pagopa/opex-dashboard` is available on npmjs:

```bash
pnpm add -D @pagopa/nx-dx@gh:latest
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
