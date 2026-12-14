# @pagopa/nx-dx

Nx plugin for PagoPA DX workspaces.

## Workflow synchronization

The workspace registers `@pagopa/nx-dx:workflows` in `sync.globalGenerators`
in `nx.json`. Run `pnpm nx sync` to generate or refresh the deployment and
release workflows. The deployment workflow includes the deployable application
choices; the generated files are named `_deploy.yaml` and `_release.yaml` in
the DX workspace, and `deploy.yaml` and `release.yaml` in consumer workspaces.
Synchronization overwrites both workflows from the plugin templates.

The release workflow calls `pagopa/dx/.github/workflows/release-v2.yaml@main`
in consumer workspaces and requires the repository secrets `GH_APP_CLIENT_ID`
and `GH_APP_KEY`.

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
