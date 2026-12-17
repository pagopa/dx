# Docker Build and Push Action

GitHub Action for building and pushing Docker images to **GitHub Container Registry (GHCR)**, **Amazon Elastic Container Registry (ECR)**, or **Azure Container Registry (ACR)**.

## Features

- 🐳 Docker image builds with multi-platform support
- 📦 Push to GHCR, Amazon ECR, or Azure ACR
- 🏷️ Automatic tagging based on semantic conventions
- 🔐 Automatic artifact attestation (GHCR only)
- ⚡ Optimized cache for fast builds
- 🎯 Support for custom build arguments
- 📝 Complete OCI metadata

## Inputs

| Input                      | Required | Default                    | Description                                                                                                                                                                |
| -------------------------- | -------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dockerfile_path`          | No       | `./Dockerfile`             | Path to the Dockerfile                                                                                                                                                     |
| `dockerfile_context`       | No       | `.`                        | Docker build context path                                                                                                                                                  |
| `docker_image_name`        | No       | `${{ github.repository }}` | Image repository path, e.g., `my-app` or `team/my-app`                                                                                                                     |
| `docker_image_description` | **Yes**  | -                          | Image description (used in OCI labels)                                                                                                                                     |
| `docker_image_authors`     | **Yes**  | -                          | Image authors (used in OCI labels), can be organization and/or teams                                                                                                       |
| `build_args`               | No       | -                          | Build arguments in `KEY=VALUE` format (multiline)                                                                                                                          |
| `build_platforms`          | **Yes**  | -                          | Target platforms (e.g., `linux/amd64,linux/arm64`). See [Docker buildx platform docs](https://docs.docker.com/reference/cli/docker/buildx/build/#platform) for all options |
| `registry`                 | No       | `ghcr`                     | Registry type: `ghcr`, `ecr`, or `acr`                                                                                                                                     |
| `acr_login_server`         | For ACR  | -                          | Azure registry's exact login server hostname, including any DNS hash, without scheme, port, or path                                                                        |
| `push_to_registry`         | No       | `true`                     | If `false`, only builds without pushing                                                                                                                                    |

## Outputs

| Output         | Description                                |
| -------------- | ------------------------------------------ |
| `image_tags`   | Complete list of tags applied to the image |
| `registry_uri` | Full URI of the registry used              |
| `image_uri`    | The full image URI including tag           |

## Tagging Strategy

The action automatically applies different tags:

- `latest` - only on the default branch
- `<version>` - for semantic tags (e.g., `v1.2.3` → `1.2.3`)
- `<major>.<minor>` - for semantic tags (e.g., `v1.2.3` → `1.2`)
- `<major>` - for semantic tags excluding v0.x (e.g., `v1.2.3` → `1`)
- `<branch-name>` - branch name for branch pushes
- `sha-<commit>` - commit SHA (first 7 characters)

## Usage Examples

### GitHub Container Registry (Default)

```yaml
name: Build and Push to GHCR

on:
  push:
    branches:
      - main
    tags:
      - "v*"

jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
      attestations: write
      id-token: write

    steps:
      - name: Checkout
        uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7.0.0

      - name: Build and Push
        uses: pagopa/dx/actions/docker-build-push@main
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          docker_image_name: my-app
          docker_image_description: "My Application"
          dockerfile_path: ./Dockerfile
          dockerfile_context: .
          build_platforms: linux/amd64,linux/arm64
```

### AWS Elastic Container Registry (ECR)

```yaml
name: Build and Push to ECR with Version Tag

on:
  push:
    tags:
      - "v*"

jobs:
  build:
    runs-on: ubuntu-latest
    environment: app-...-cd
    env:
      AWS_REGION: eu-central-1
      ROLE_ARN: ${{ secrets.ROLE_ARN }}
    permissions:
      contents: read
      packages: read
      id-token: write
      attestations: write

    steps:
      - name: Checkout
        uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7.0.0

      - name: Cloud Login
        uses: pagopa/dx/actions/csp-login@main

      - name: Extract version from tag
        id: version
        run: echo "tag=${GITHUB_REF#refs/tags/v}" >> $GITHUB_OUTPUT

      - name: Build and Push to ECR
        uses: pagopa/dx/actions/docker-build-push@main
        with:
          registry: ecr
          additional_tag: ${{ steps.version.outputs.tag }}
          docker_image_name: my-app
          docker_image_description: "My Application"
          dockerfile_path: ./Dockerfile
          dockerfile_context: .
          build_platforms: linux/arm64
```

> **Note**: For ECR, the `aws-actions/amazon-ecr-login` action is executed automatically. You only need to configure AWS credentials beforehand.

### Azure Container Registry (ACR)

In the release job, sign in with the federated App CD managed identity and give each application its own image repository path:

```yaml
permissions:
  contents: read
  id-token: write

steps:
  - name: Checkout
    uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7.0.0

  - name: Sign in with the App CD managed identity
    uses: azure/login@532459ea530d8321f2fb9bb10d1e0bcf23869a43 # v3.0.0
    with:
      client-id: ${{ secrets.ARM_CLIENT_ID }}
      tenant-id: ${{ secrets.ARM_TENANT_ID }}
      subscription-id: ${{ secrets.ARM_SUBSCRIPTION_ID }}

  - name: Build and push to ACR
    id: image
    uses: pagopa/dx/actions/docker-build-push@main
    with:
      registry: acr
      acr_login_server: ${{ vars.ACR_LOGIN_SERVER }}
      docker_image_name: my-app
      docker_image_description: My Application
      docker_image_authors: My Team
      build_platforms: linux/amd64
```

Set `ACR_LOGIN_SERVER` to the registry's `loginServer` value, e.g.,
`myregistry-abc123.azurecr.io`. The `image_uri` output is
`myregistry-abc123.azurecr.io/my-app:<tag>`.
With `push_to_registry: "false"`, omit Azure sign-in; the action still uses the
requested ACR hostname for tags but does not log in or push.

## Registry Prerequisites

### GHCR Prerequisites

- Workflow permissions: `packages: write`, `attestations: write`, `id-token: write`, `contents: read`
- Environment variable: `GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}`

### ACR Prerequisites

- An existing Azure public-cloud registry reachable from the runner.
- For pushes, an authenticated Azure CLI session and an identity with push
  permissions (e.g., the App CD identity with `AcrPush` on a registry using
  registry-level RBAC). There is no admin credential or PAT fallback.
- For pushes, Azure CLI, `curl`, `jq`, and Docker on the runner.

### ECR Prerequisites

- ECR repository must exist before pushing
- AWS credentials configured (recommended: `pagopa/dx/actions/csp-login@main`)
- Required IAM permissions:
  - `ecr:CompleteLayerUpload`
  - `ecr:GetAuthorizationToken`
  - `ecr:UploadLayerPart`
  - `ecr:CompleteLayerUpload`
  - `ecr:InitiateLayerUpload`
  - `ecr:BatchCheckLayerAvailability`
  - `ecr:BatchGetImage`
  - `ecr:GetDownloadUrlForLayer`
  - `ecr:PutImage`

## OCI Labels

The action automatically applies these OCI labels:

- `org.opencontainers.image.title` - Image name
- `org.opencontainers.image.description` - Description
- `org.opencontainers.image.authors` - Authors
- `org.opencontainers.image.url` - Repository URL
- `org.opencontainers.image.source` - GitHub source URL
- `org.opencontainers.image.version` - Version (from tag)
- `org.opencontainers.image.created` - Creation timestamp
- `org.opencontainers.image.revision` - Commit SHA

## Cache

The action uses GitHub Actions cache to speed up subsequent builds:

- `cache-from: type=gha` - Read from cache
- `cache-to: type=gha,mode=min` - Write only essential layers
