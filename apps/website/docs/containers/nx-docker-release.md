---
sidebar_position: 2
---

# Release Docker images with the Nx Docker plugin

This page describes `@pagopa/nx-docker`, the Nx plugin that infers
`docker:build`, `docker:push`, and `docker:run` targets for every project with a
`Dockerfile`, regardless of its language or framework.

## When to use this guide

Use this guide if your repository:

- is an Nx monorepo that publishes one or more Docker images
- wants Docker build/push targets to be inferred automatically, without
  hand-writing `docker:build`/`docker:push` targets per project
- wants image tags computed with feature parity to `docker/metadata-action`
  (short sha, branch ref, semver, `latest`)
- prefers DX conventions and inferred metadata over workspace-specific plugin
  configuration

## Why use the DX plugin alone

`@pagopa/nx-docker` owns every inferred Docker target. It adds OCI
labels and annotations, reproducible build flags, multi-platform builds, the DX
tag strategy, and a local `docker:run` workflow.

Do not register `@nx/docker` alongside this plugin. Its Docker Release
integration treats Docker targets as release-versioning inputs and can prompt
for an interactive `production` or `hotfix` scheme. The DX plugin uses
`container-image` target metadata instead, so `nx release` does not enter that
interactive flow. For projects configured with
`nx.release.docker.repositoryName`, the plugin adds a custom publisher that
pushes the primary semver tag and its aliases.

## nx.json configuration

Install and configure the plugin with:

```bash
pnpm nx add @pagopa/nx-docker
```

The generator registers `@pagopa/nx-docker`. For a manual
configuration, use:

```json
{
  "plugins": [
    {
      "plugin": "@pagopa/nx-docker",
      "options": {
        "imageAuthors": "Custom Team",
        "imageNamePrefix": "custom/repository",
        "imageUrl": "https://example.com/custom/repository"
      }
    }
  ]
}
```

While no options are strictly required since they all have default values, they
can still be fully customized when the inferred DX conventions do not fit. The
plugin:

- uses fixed `docker:build` and `docker:push` target names
- reads the default branch from `defaultBase`, falling back to `main`
- reads the registry from `release.docker.registryUrl`, falling back to
  `ghcr.io`
- derives repository name and URL from Git `origin`, falling back to the root
  package name and PagoPA organization convention
- defaults OCI authors to `PagoPA`
- builds for `linux/amd64,linux/arm64`

The optional `imageAuthors`, `imageNamePrefix`, and `imageUrl` settings shown
above configure OCI metadata shared by every inferred target.

## Generated targets

For every project with a `Dockerfile`, the plugin infers:

- **`docker:build`** — builds the image, tagging it with the strategy described
  below
- **`docker:push`** — pushes the built tags to the configured `registry`
- **`docker:run`** — builds the image if needed, then runs its local untagged
  alias

Application compilation and packaging stay inside the Dockerfile. The plugin
does not assume Node.js, pnpm, or any application framework.

Run them like any other Nx target:

```bash
pnpm nx run my-project:docker:build
pnpm nx run my-project:docker:push
pnpm nx run my-project:docker:run -- --port 3000:3000
```

When running inside a GitHub Actions job, `docker:build`, `docker:push` and
`nx-release-publish` also report pushed image tags — or build/push failures — to
the job summary (`GITHUB_STEP_SUMMARY`).

## Publish and deploy private images from Azure Container Registry

Use [`release-v2.yaml`](../pipelines/nx-release.md) to publish the versioned image
with Nx Release and [`deploy-v1.yaml`](../azure/application-deployment/deploy-container-image.md)
to deploy it. Neither workflow needs a registry input: both read the registry
and repository from the image name the plugin resolves for the project.

Set `nx.release.docker.registryUrl` in `package.json` (or
`release.docker.registryUrl` in `project.json`) to the exact Azure public-cloud
login server, including any DNS hash, for example
`myregistry-abc123.azurecr.io`. That is enough: the default image name,
`<registry>/<owner>/<repository>/<project>` (for example
`myregistry-abc123.azurecr.io/pagopa/io-denunce/sdi-ca`), already sits under
the prefix App CD can push to. Projects without their own registry use
`release.docker.registryUrl` from `nx.json`, then `ghcr.io`.

To choose another image repository, set `nx.release.docker.repositoryName` in
`package.json`, or `release.docker.repositoryName` in `project.json` for
Docker-only projects (`metadata.docker.repositoryName` is still supported). For
ACR it must keep the `<owner>/<repository>/` prefix, for example
`pagopa/io-denunce/sdi-ca`. Keep the same repository for `docker:push` and Nx
Release.

Apps in the same repository can mix public GHCR and private ACR images, and
several apps can share one ACR with distinct repository names.

Use a registry in "RBAC Registry + ABAC Repository Permissions" mode. In that
mode `Contributor`, `AcrPush`, and `AcrPull` grant no image push or pull. App CD
needs **Container Registry Repository Writer** to push and resolve digests; do
not assign it manually. Set `container_registry_id` in the DX GitHub
environment bootstrap (`~> 8.0`, with azurerm >= 4.60), which grants it to App
CD for repositories starting with `<owner>/<repository>/` (for example
`pagopa/io-denunce/`). The workload identity needs
**Container Registry Repository Reader** to pull. Separate image repositories
isolate permissions only when those assignments are scoped to the repository
with ABAC conditions.

For ACR, configure `ARM_CLIENT_ID`, `ARM_TENANT_ID`, and `ARM_SUBSCRIPTION_ID`
as secrets of the App CD environment passed to `environment` (for example
`app-prod-cd`), and pass them by name when calling `release-v2.yaml`. The
release job runs in that environment, so the values resolve from its secrets.
GHCR and npm releases pass nothing.

```yaml
jobs:
  release:
    permissions:
      contents: write
      id-token: write
      packages: write
      pull-requests: write
    uses: pagopa/dx/.github/workflows/release-v2.yaml@main
    with:
      environment: app-prod-cd
    secrets:
      app-client-id: ${{ secrets.GH_APP_CLIENT_ID }}
      app-private-key: ${{ secrets.GH_APP_KEY }}
      ARM_CLIENT_ID: ${{ secrets.ARM_CLIENT_ID }}
      ARM_TENANT_ID: ${{ secrets.ARM_TENANT_ID }}
      ARM_SUBSCRIPTION_ID: ${{ secrets.ARM_SUBSCRIPTION_ID }}
```

`nx-release` detects ACR on its own: after selecting the projects to publish, it
reads each one's resolved `docker:push` image name. Only if some use a
`*.azurecr.io` login server does it sign in to Azure with App CD OIDC and run
`az acr login` once per distinct login server; it fails if the `ARM_*` values
are missing. It then signs out of Azure CLI, publishes with Nx Release, and
logs Docker out of those registries at the end, even when publishing fails.
`@pagopa/nx-docker` builds and pushes but does not authenticate.

`az acr login` and the digest lookup in `deploy-v1.yaml` need ARM read on the
registry: they find it through Azure Resource Manager in the subscription App
CD signs in to. App CD's subscription `Reader` role covers this, so keep the
registry in that subscription. This control-plane read does not authorize
pushes: App CD still needs the repository-scoped
**Container Registry Repository Writer** assignment from `container_registry_id`
for the push itself.

This keeps the Azure CLI session out of Nx, but has limits. Until the logout
step, `~/.docker/config.json` holds an ACR refresh token valid for about three
hours, which every Nx task and plugin in the job can read. The job also keeps
`id-token: write`, so code in the job can still request a new GitHub OIDC
token. The shipped release workflow runs on a GitHub-hosted runner, so the
authenticated public ACR endpoint must be reachable from it. For
private-endpoint-only registries, run Nx Release in a caller-managed workflow
on a self-hosted runner with network access to ACR.

## Image name and per-project overrides

By default the image name is `{registry}/{imageNamePrefix}/{image-slug}`, where
`image-slug` is the project's `package.json` `name`, normalized for OCI image
names, or a path-derived slug for projects without a `package.json`. Npm scopes
are retained: `@team-a/api` becomes `team-a-api` and `@team-b/api` becomes
`team-b-api`. Projects with the same unscoped name therefore publish to distinct
repositories.

Use `nx.docker` for project-specific Docker build and push settings:

```json
{
  "nx": {
    "docker": {
      "repositoryName": "pagopa/my-image-name",
      "contextPath": ".",
      "dockerfilePath": "apps/my-app/Dockerfile",
      "platform": "linux/amd64"
    }
  }
}
```

`repositoryName` pins the image repository; `contextPath` and `dockerfilePath`
are workspace-relative; `platform` is passed directly to
`docker buildx --platform`. All four values are optional.

`nx.release.docker.repositoryName` has a separate Nx Release meaning: it
replaces the project's `nx-release-publish` target with Docker publishing. Use
it only for projects that publish Docker images through Nx Release and do not
need the default npm publisher. Projects that publish both an npm package and a
Docker image should configure `nx.docker.repositoryName` and publish the image
from a release-tag workflow.

For a JavaScript project released only as a Docker image, set `"private": true`
in `package.json`. This prevents Nx's JavaScript/package plugin from inferring
npm publishing, but it does **not** disable the custom Docker
`nx-release-publish` target inferred from `nx.release.docker.repositoryName`.
Keep Docker build settings, such as `platform`, under `nx.docker`:

```json
{
  "private": true,
  "nx": {
    "docker": {
      "platform": "linux/amd64"
    },
    "release": {
      "docker": {
        "repositoryName": "pagopa/my-image-name"
      }
    }
  }
}
```

### Container-only projects

For a Docker-only project without `package.json`, keep its durable release
version in `project.json` and use the plugin's VersionActions implementation:

```json
{
  "metadata": {
    "docker": {
      "contextPath": "containers/my-container",
      "platform": "linux/amd64",
      "repositoryName": "pagopa/my-container"
    },
    "version": "0.0.2"
  },
  "release": {
    "version": {
      "currentVersionResolver": "disk",
      "versionActions": "@pagopa/nx-docker/release/version-actions"
    }
  }
}
```

`metadata.docker` accepts the same `contextPath`, `dockerfilePath`, and
`platform` build overrides as `nx.docker`. The plugin infers
`nx-release-publish` from `metadata.docker.repositoryName`. `pnpm nx release`
updates `metadata.version`; the publish step builds and pushes the image using
that version. No package manifest or temporary version file is needed.

## Nx Release configuration

Do not configure `release.docker.versionSchemes` or an `@nx/docker` plugin for
this flow. The DX publisher reads the version produced by Nx from the project's
`package.json`, or `project.json` `metadata.version` for a container-only
project, then derives the Docker aliases itself. This keeps Git release tags,
package versions, and Docker image versions aligned without interactive scheme
selection.

## Tag strategy

Every CI build gets a `sha-<short>` tag and a slugified branch-ref tag, plus
`latest` on the default branch. A semantic release publishes:

- full version, for example `1.4.2`
- minor alias, for example `1.4`
- major alias, for example `1` (omitted for `0.x` releases)
- `latest` when the version is the highest release for the project

A prerelease, such as `1.4.2-rc.1`, publishes only its complete prerelease tag.
It never updates the stable major, minor, or `latest` aliases.

This mirrors `docker/metadata-action`'s default `flavor: latest=auto`, using
local project release tags as source of truth.

## Private images on Azure Container Registry

To publish a project to a private Azure Container Registry instead of GHCR, set
`nx.docker.registry` (or `metadata.docker.registry` in `project.json`) to the
registry's login server. The plugin does not log in: the job running
`docker:push` must authenticate to the registry first. To create the registry,
publish the first image, and deploy it to Azure Container Apps, see
[Publishing Private Images to Azure Container Registry](../azure/application-deployment/private-acr-images.md).

## Scoping the release-version Docker build to selected projects

`nx release version` runs `docker:build` for every affected project through Nx's
own `preVersionCommand` hook, but doesn't forward whatever
`--projects`/`--groups` filter was passed to `nx release version` — so by
default a release build always falls back to `nx affected`. To scope it to
specific projects instead (e.g. when testing a single project's release
locally), wire the plugin's `docker-prebuild` script into your `nx.json`:

```jsonc
{
  "release": {
    "docker": {
      "preVersionCommand": "node ./node_modules/@pagopa/nx-docker/dist/docker-prebuild.js",
    },
  },
}
```

Then export `NX_RELEASE_DOCKER_PROJECTS` (a comma/space-separated list of
project names or patterns) alongside `--projects` when invoking the release:

```bash
NX_RELEASE_DOCKER_PROJECTS=my-project \
  pnpm exec nx release version --projects=my-project --dry-run
```

## Installing in another repository

```bash
pnpm add -D @pagopa/nx-docker
```

After installing, register the plugin in your own `nx.json` exactly as shown in
[nx.json configuration](#nxjson-configuration) above.

## Related documentation

- [Building Docker Images](./docker-image-build.md)
- [Automate versioning and publishing with Nx](../pipelines/nx-release.md)
- [Publishing Private Images to Azure Container Registry](../azure/application-deployment/private-acr-images.md)
