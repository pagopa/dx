# Nx DX Docker Plugin

`@pagopa/nx-docker` is an Nx plugin that infers Docker targets with workspace-wide Docker conventions.

It provides the Docker target inference with:

- automatic Docker build context selection
- automatic `--file` resolution relative to the selected build context
- automatic OCI image labels
- passthrough metadata tags and labels attached to the inferred Docker build target
- a custom `nx-release-publish` executor that publishes the release image and its semver aliases

## Requirements

- Node.js 22 or newer
- Nx workspace
- Docker available in the environment that runs build or publish targets

## Installation

The package is published to GitHub Packages. With pnpm 12+, install through
the [`gh:` registry prefix](https://pnpm.io/registries#prefix) without
configuring scope routing. The prefix belongs to the version, so the package
name comes first:

```bash
pnpm add -D @pagopa/nx-docker@gh:latest
```

All package managers need authentication to download from GitHub Packages.
Configure the token in the consuming repository's `.npmrc`:

```ini
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Set `GITHUB_TOKEN` to a token with permission to read packages. In GitHub
Actions, use a workflow token with `packages: read`.

For npm or Yarn, also configure the `@pagopa` scope in `.npmrc` to route
package requests to GitHub Packages:

```ini
@pagopa:registry=https://npm.pkg.github.com
```

Then install the package as a development dependency in the target monorepo:

```bash
npm install -D @pagopa/nx-docker
# or
yarn add -D @pagopa/nx-docker
```

Then register it in `nx.json`.

Do not register `@nx/docker` alongside this plugin. The DX plugin infers the
complete Docker target set itself, including `docker:run`. Keeping the upstream
plugin out prevents Nx Release from treating those targets as Docker release
versioning inputs and prompting for a `production` or `hotfix` scheme.

## Configure The Plugin

No plugin options are required when the default target names are acceptable.

Minimal configuration:

```json
{
  "plugins": ["@pagopa/nx-docker"]
}
```

Optional overrides:

```json
{
  "plugins": [
    {
      "plugin": "@pagopa/nx-docker",
      "options": {
        "buildTarget": {
          "name": "docker:build",
          "args": ["--platform linux/arm64,linux/amd64"],
          "metadata": {
            "tags": [
              "type=raw,value=latest,enable={{is_default_branch}}",
              "type=semver,pattern={{version}}",
              "type=semver,pattern={{major}}.{{minor}}",
              "type=ref,event=branch",
              "type=sha"
            ],
            "labels": ["com.acme.channel=stable"]
          }
        },
        "dockerImageAuthors": "PagoPA"
      }
    }
  ]
}
```

### Supported Options

Plugin options in `nx.json` are all optional.

The plugin accepts these optional parameters:

- `buildTarget`: customizes the inferred Docker build target name and build options.
- `buildTarget.metadata.tags`: optional tag descriptors preserved on the inferred Docker build target for downstream tooling or workspace-specific release flows.
- `buildTarget.metadata.labels`: optional additional labels expressed as `key=value` entries. They are appended after the automatic OCI labels, so repeated keys can override the defaults.
- `dockerImageAuthors`: value used for the `org.opencontainers.image.authors` OCI label. When omitted, the plugin tries to use the GitHub organization or owner extracted from the workspace `origin` remote. If that information is unavailable, it falls back to `PagoPA`.

The plugin does not require any mandatory custom parameters.

### Default Runtime Conventions

The plugin applies these defaults even when they are not declared in `nx.json`:

- `DOCKER_BUILDKIT=1` is injected into the inferred Docker build target unless the target already defines `DOCKER_BUILDKIT`.
- OCI labels are generated automatically from project metadata and workspace Git metadata.
- optional metadata tags and labels are attached to the inferred Docker build target.
- Projects configured for Docker release publishing get a custom `nx-release-publish` target.
- target option objects without an explicit `name` are normalized to `docker:build`

### `docker:run` Behavior

The plugin infers `docker:run` directly. It depends on `docker:build` and runs
the local, untagged image produced by that target. This preserves the standard
`nx run <project>:docker:run -- --port 3000:3000` workflow without activating
Nx's experimental Docker release versioning.

Local `docker:build` targets use the first configured platform so the result
can be loaded into Docker's local image store. `docker:push` targets preserve
all configured platforms and publish the resulting multi-platform image.

To capture the immutable digest of the image from that invocation, run:

```bash
pnpm nx run my-app:docker:push --metadataFile=/path/to/new/image-metadata.json
```

Use a fresh file path in an existing directory. Relative paths resolve from
the workspace root. After a successful push, read `containerimage.digest`
from the Buildx JSON and deploy `<imageName>@<digest>` instead of resolving a
mutable tag. If there are no CI tags, the push is skipped and no file is written.

### Private Registry Authentication

When `NPM_CONFIG_USERCONFIG` points to an npmrc file, `docker:build` and
`docker:push` pass that file to the build as the `npmrc` BuildKit secret.
The token never appears on the command line or in an image layer. The
`setup-npm-registry` action prepares this file for the workflow token. Mount
the secret at the npmrc path for the install step:

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    pnpm install --frozen-lockfile
```

Without the variable, no secret is passed and the build runs as before.
A missing path or one that does not point to a regular file is skipped with
a warning. Other filesystem errors fail the target before Docker runs.

### Nx Release Behavior

Do not configure `release.docker.versionSchemes` for this plugin. The inferred
`nx-release-publish` target reads the version produced by Nx from `package.json`
or `project.json` `metadata.version`, then derives semver aliases itself. This
keeps Docker publishing non-interactive while preserving the project's Nx
release version as the source of truth.

## How Target Inference Works

The plugin discovers Dockerfiles and infers each project's Docker targets.

For each inferred Docker project it:

1. creates `docker:build` and `docker:push` backed by this plugin's executors
2. resolves workspace-relative Docker contexts, Dockerfiles, and platforms
3. adds OCI labels and the DX image-tag strategy
4. adds `nx-release-publish` when a project declares a Docker release repository

The plugin preserves unrelated build arguments already defined on the inferred target.

## Workspace Release Composition

For package projects, set `nx.release.docker.repositoryName` or
`release.docker.repositoryName` in `package.json`. The plugin then replaces
Nx's publish target with its Docker publisher. Docker-only projects declare the
repository and version in `project.json` metadata, as shown below.

## Build Context Resolution

The plugin inspects the Dockerfile to choose the narrowest valid build context.

It parses local `COPY` and `ADD` instructions in both shell form and JSON-array form, then:

- ignores `ADD` sources that point to remote URLs
- ignores stage-to-stage copies declared with `--from`
- collects candidate contexts from directories under the project root and from ancestor directories up to the workspace root
- keeps only the contexts that can resolve every local source path referenced by the Dockerfile
- selects the deepest valid context so Docker sends the smallest practical build context

If the Dockerfile does not reference any local `COPY` or `ADD` sources, the project root is used as the build context.

## Automatic OCI Labels

The plugin adds these labels to the Docker build target:

- `org.opencontainers.image.title`
- `org.opencontainers.image.description`
- `org.opencontainers.image.authors`
- `org.opencontainers.image.url`
- `org.opencontainers.image.source`
- `org.opencontainers.image.revision` when the workspace has a readable `HEAD`

It also appends `--provenance=false`.

### Metadata Sources

The label values are resolved from project metadata in this order:

- `project.json` inside the project root
- `package.json` inside the project root
- workspace Git metadata discovered from the `origin` remote when repository information is not declared locally

The `source` label always points to the project directory inside the repository.
The `repository` field is therefore optional when the workspace Git remote already identifies the source repository.

## Metadata Tags And Labels

`buildTarget.metadata.tags` and `buildTarget.metadata.labels` are preserved on the inferred Docker build target.

The plugin does not interpret or expand those values at build time. Their purpose is to make the enriched target shape visible in `nx show project` output and available to downstream tooling or workspace-specific release orchestration.

`buildTarget.metadata.labels` is appended after the automatic OCI labels in the inferred target options.

## Publish Flow

The package provides one executor:

- `@pagopa/nx-docker:release-publish`

This executor is reached through the inferred `nx-release-publish` target.

Its behavior is:

1. read the released version from the project's `package.json`, or from
   `project.json` `metadata.version` for Docker-only projects
2. compute the immutable version, major/minor, and `latest` tags
3. in dry-run mode, print the tags that would be published and stop
4. otherwise rebuild the image with Buildx and push every release tag

The versioned `package.json` is the cross-job release contract. The executor does not read, create, or require `tmp/<projectRoot>/.docker-version`, so versioning and publishing can safely run on different CI runners.

### Executor Options

The inferred `nx-release-publish` target provides the Docker build context, Dockerfile, image name, platform, and project root automatically.

The `release-publish` executor supports these options:

- `dryRun`: log the publish plan without pushing images

`NX_DRY_RUN=true` is also honored.

## Expected Project Metadata

Package projects can configure Docker release publishing in `package.json`:

```json
{
  "name": "dockerapp",
  "description": "Example Docker application",
  "repository": {
    "url": "https://github.com/acme/example-monorepo"
  },
  "release": {
    "docker": {
      "repositoryName": "acme/dockerapp"
    }
  }
}
```

Docker-only projects use `project.json` instead:

```json
{
  "metadata": {
    "docker": {
      "contextPath": "containers/my-runner",
      "platform": "linux/amd64",
      "repositoryName": "pagopa/my-runner"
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

Nx Release updates `metadata.version`; the custom publisher consumes the same
value in a later job, without relying on a temporary file.

## Per-Project Registry

Images go to `release.docker.registryUrl` from `nx.json`, or `ghcr.io` when
unset. A project can push to a different registry, such as a private Azure
Container Registry (ACR), by declaring its exact login server:

```json
{
  "name": "my-app",
  "nx": {
    "docker": { "registry": "myregistry-abc123.azurecr.io" },
    "release": { "docker": { "repositoryName": "my-app" } }
  }
}
```

Docker-only projects set `metadata.docker.registry` in `project.json`. The
value is a lowercase host (optionally with a port), without scheme or path.
Copy it from the registry's `loginServer` property: ACR hostnames can include
a DNS hash that cannot be derived from the registry name.

`docker:push` and `nx-release-publish` then use
`<registry>/<repositoryName>` as the image name. Read it with
`nx show project my-app --json` at `targets["docker:push"].options.imageName`.

Apps in the same repository can use different registries, for example a public
image on GHCR and a private one on ACR. Several apps can also share one ACR,
each with its own `repositoryName`. The workflow provides a single Entra token
in `ACR_ACCESS_TOKEN`; for each push, the plugin exchanges it for a token
scoped to that project's ACR and logs in to that registry only.

### Azure Container Registry Login

For registries ending in `.azurecr.io`, `docker:push` and `nx-release-publish`
log in on their own, using a temporary token passed by the workflow:

1. read `ACR_ACCESS_TOKEN`, an Entra token for the
   `https://containerregistry.azure.net` audience, and the optional
   `ARM_TENANT_ID`;
2. exchange the token at `https://<registry>/oauth2/exchange` for an ACR
   refresh token;
3. pass the refresh token to `docker login` on stdin;
4. push with Buildx, then run `docker logout`, even when the push fails.

The plugin never runs `az` and does not need an Azure CLI session. Sign in to
Azure in the workflow with a federated identity that has `AcrPush` on the
registry, export the token, then sign out before running Nx:

```yaml
- uses: pagopa/dx/actions/csp-login@main
- name: Push image
  run: |
    ACR_ACCESS_TOKEN="$(az account get-access-token \
      --resource https://containerregistry.azure.net \
      --query accessToken --output tsv)"
    echo "::add-mask::$ACR_ACCESS_TOKEN"
    export ACR_ACCESS_TOKEN
    az logout
    pnpm nx run my-app:docker:push
```

Keep the token in the step's shell instead of `$GITHUB_ENV`, so later steps
cannot read it.

A missing token fails the push with a clear error before Buildx runs. Without
`ARM_TENANT_ID`, the exchange omits the tenant. Registries other than ACR are
not affected. Locally, export `ACR_ACCESS_TOKEN` yourself to push to ACR.

The token never appears in command arguments or plugin logs, and it is removed
from the Buildx environment. It remains readable by all Nx code and plugins
running in the same step, and is valid for about an hour on every ACR where
the identity has `AcrPush`. Keep that step limited to the Nx push. Avoid
registry admin credentials and personal access tokens.

## Package Development

Build the package from the workspace root with:

```bash
pnpm nx build @pagopa/nx-docker
```

The build generates the compiled files under `dist`.
