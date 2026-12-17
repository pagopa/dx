---
sidebar_position: 2
sidebar_label: Private Images on Azure Container Registry
---

# Publishing Private Images to Azure Container Registry

This guide walks through running an Azure Container App from a private image in
Azure Container Registry (ACR), end to end:

1. create the registry and a runtime pull identity with Terraform
2. configure the Nx project to publish to the registry
3. publish the first image before the Container App exists
4. create the Container App from that image
5. let the
   [Release Azure Container App workflow](./release-container-app.md#deploy-a-private-image-from-azure-container-registry)
   build, publish, and deploy every later version

The workflow reference describes the inputs and the exact behavior of ACR mode.
This page covers the setup around it.

:::info Private means authenticated

An image is private because pulling it requires an Entra ID identity with a
registry role, not because the registry is unreachable from the internet. The
setup below keeps the registry's public endpoint, disables anonymous pull and
the admin user, and authenticates every push and pull with a managed identity.

:::

## Who can do what

| Identity                                      | Role on the registry                                                    | Used for                                                 |
| --------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------- |
| App CD identity (GitHub OIDC, `<env>-cd`)     | **AcrPush**, inherited from the `DX App CD Resource Groups` custom role | Publishing images from GitHub Actions                    |
| Container App runtime user-assigned identity  | **AcrPull**, assigned on the registry                                   | Pulling the image when Azure starts a revision           |
| Registry admin user, tokens, or personal keys | None: keep them disabled                                                | Not used. No registry credentials are stored in secrets. |

## Prerequisites

- An Nx workspace managed with pnpm that uses
  [`@pagopa/nx-docker`](../../containers/nx-docker-release.md) and has a
  `Dockerfile` for the application.
- A DX environment bootstrapped with `azure_github_environment_bootstrap`, so
  the repository has the `<environment>-cd` GitHub environment and its App CD
  OIDC identity.
- A Container App Environment for the application.

## 1. Prepare the App CD identity

Do these steps once per subscription and environment, before the first push:

1. **Restrict the App CD environment.** Any job that can use the
   `<environment>-cd` GitHub environment can request the App CD token and push
   images. Limit its **Deployment branches and tags** to trusted release refs.
   With `github_environment_bootstrap`, set `repository.app_cd_policy_branches`
   and `repository.app_cd_policy_tags` (defaults: `main` and no tags), then
   protect those branches.
2. **Upgrade and re-apply the core infrastructure** in each subscription to the
   `azure_core_infra` release that adds **AcrPush** to the
   `DX App CD Resource Groups` custom role. Existing App CD role assignments
   then inherit AcrPush. No new role assignment is needed for publishing.
3. **Place the registry in a resource group assigned to App CD.** Use the
   environment's main resource group or a resource group listed in the
   bootstrap's `additional_resource_group_ids`. To use another group, add it to
   `additional_resource_group_ids` and re-apply the bootstrap. This grants all
   the bootstrap's usual group-level permissions, so use only groups in the
   application's trust domain.

The inherited role lets App CD push to and pull from **every** registry in
those resource groups. See
[Custom Roles](../iam/custom-roles.md) and the `azure_core_infra` README for the
role details.

## 2. Create the registry and the pull identity

Define the registry in the caller repository's `infra/resources/<env>/`
configuration. DX does not provide a reusable ACR module; use the `azurerm`
resource directly. `role_assignment_mode` requires `hashicorp/azurerm` 4.81.0
or later:

```hcl
terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.81"
    }
    dx = {
      source  = "pagopa-dx/azure"
      version = "~> 0.12"
    }
  }
}
```

Then add the registry, a user-assigned identity for the Container App, and the
AcrPull assignment:

```hcl
data "azurerm_resource_group" "payments" {
  name = provider::dx::resource_name(merge(local.naming_config, {
    name          = "payments"
    resource_type = "resource_group"
  }))
}

resource "azurerm_container_registry" "payments" {
  # Globally unique, 5-50 lowercase letters and digits only.
  name                = "dxpitnpaymentsacr01"
  resource_group_name = data.azurerm_resource_group.payments.name
  location            = data.azurerm_resource_group.payments.location
  sku                 = "Standard"

  admin_enabled                 = false
  anonymous_pull_enabled        = false
  public_network_access_enabled = true
  role_assignment_mode          = "LegacyRegistryPermissions"

  tags = local.tags
}

resource "azurerm_user_assigned_identity" "payments_api" {
  name = provider::dx::resource_name(merge(local.naming_config, {
    name          = "payments-api"
    resource_type = "managed_identity"
  }))
  resource_group_name = data.azurerm_resource_group.payments.name
  location            = data.azurerm_resource_group.payments.location

  tags = local.tags
}

resource "azurerm_role_assignment" "payments_api_acr_pull" {
  scope                = azurerm_container_registry.payments.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.payments_api.principal_id
  principal_type       = "ServicePrincipal"
}

output "acr_login_server" {
  value = azurerm_container_registry.payments.login_server
}
```

Why these settings:

- **`role_assignment_mode = "LegacyRegistryPermissions"`** is shown as **RBAC
  Registry Permissions** in the Azure portal. It is the `azurerm` default; set
  it explicitly so the intent is visible. In **RBAC Registry + ABAC Repository
  Permissions** mode, Azure does not honor AcrPush and AcrPull, so both the
  workflow and the Container App would lose access.
- **`admin_enabled = false`** and **`anonymous_pull_enabled = false`** keep
  managed identities as the only way in.
- **A user-assigned identity** exists and holds AcrPull before the Container
  App is created, so Azure can pull the first image. A system-assigned identity
  only exists after the app, too late for its first revision.
- **AcrPull on the registry** is the narrowest scope that registry permissions
  mode supports.

Apply the configuration, then read the exact login server:

```bash
terraform output -raw acr_login_server
```

Use this value everywhere a registry host is needed. Some registries have a DNS
name label hash in the login server, such as `dxpitnpaymentsacr01-abc123.azurecr.io`,
which you cannot derive from the registry name.

### Network reachability

GitHub-hosted runners, which the release workflow uses, push over the
registry's public endpoint. Keep `public_network_access_enabled = true`.
Private endpoints and IP network rules need the Premium SKU and block those
runners. A registry reachable only through a private endpoint is not supported
by the workflow.

The Container App Environment must also reach the registry to pull. If the
environment's outbound traffic is restricted, allow the registry's endpoints.

## 3. Configure the Nx project

Point the project's Docker targets at the registry and choose one image
repository per application. Separate repositories keep images organized and
prevent tag collisions between apps; they do **not** restrict access, because
both roles apply to the whole registry.

For a project with a `package.json`:

```json
{
  "name": "payments-api",
  "private": true,
  "nx": {
    "docker": {
      "registry": "dxpitnpaymentsacr01.azurecr.io",
      "repositoryName": "payments/api",
      "platform": "linux/amd64"
    }
  }
}
```

For a Docker-only project, set the same keys in `project.json` under
`metadata.docker`.

`nx.docker.repositoryName` changes only the `docker:build` and `docker:push`
image name. Use `nx.release.docker.repositoryName`, as in the workflow
reference, only when Nx Release should also publish this image, and
authenticate the Nx Release job to ACR. See
[image names and overrides](../../containers/nx-docker-release.md#image-name-and-per-project-overrides).

Check the result. It must print `<login server>/payments/api`:

```bash
pnpm nx show project payments-api --json | jq -r '.targets["docker:push"].options.imageName'
```

:::note `docker:push` publishes only in GitHub Actions

`docker:push` computes its tags from GitHub Actions variables, such as the
commit SHA and branch. Outside a GitHub Actions job it skips publishing and
exits successfully, so running it locally does not push an image.

:::

## 4. Publish the first image

The release workflow updates an existing Container App by copying its active
revision. It cannot create the first revision, and Terraform needs an image
that already exists to create the app. Publish one image first with a separate
manual workflow that runs as App CD:

```yaml title=".github/workflows/publish-payments-api-image.yaml"
name: Publish payments-api image

on:
  workflow_dispatch:

jobs:
  publish:
    runs-on: ubuntu-26.04
    environment: prod-cd
    permissions:
      contents: read
      id-token: write
      packages: read
    env:
      ARM_CLIENT_ID: ${{ secrets.ARM_CLIENT_ID }}
      ARM_SUBSCRIPTION_ID: ${{ secrets.ARM_SUBSCRIPTION_ID }}
      ARM_TENANT_ID: ${{ secrets.ARM_TENANT_ID }}
      PROJECT_NAME: payments-api
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      - uses: jdx/mise-action@c2a87611a18de5b3828c5652fe268e992400cb5c # v4.3.0
        with:
          install_args: "node pnpm jq"
          minimum_release_age: 7d

      - uses: pagopa/dx/actions/setup-nx-workspace@main

      - uses: pagopa/dx/actions/csp-login@main

      - uses: docker/setup-qemu-action@99012661954931238ded8c8b007157a8430204e1 # v4.4.0

      - uses: docker/setup-buildx-action@bb05f3f5519dd87d3ba754cc423b652a5edd6d2c # v4.2.0

      - name: Publish image to ACR
        run: |
          set -euo pipefail

          repository="$(pnpm nx show project "$PROJECT_NAME" --json |
            jq -er '.targets["docker:push"].options.imageName')"
          login_server="${repository%%/*}"

          # Exchange the Azure CLI token at the login server, as the release workflow does.
          token="$(az account get-access-token --resource https://containerregistry.azure.net \
            --query accessToken --output tsv --only-show-errors)"
          refresh_token="$(printf '%s' "$token" | curl --disable --proto '=https' --max-time 30 --fail --silent --show-error \
            --data-urlencode 'grant_type=access_token' --data-urlencode "service=$login_server" \
            --data-urlencode "tenant=$ARM_TENANT_ID" --data-urlencode 'access_token@-' \
            "https://$login_server/oauth2/exchange" | jq -er '.refresh_token | strings | select(length > 0)')"
          printf '%s' "$refresh_token" | docker login "$login_server" \
            --username 00000000-0000-0000-0000-000000000000 --password-stdin

          metadata_file="$(mktemp "$RUNNER_TEMP/acr-build.XXXXXXXX")"
          pnpm nx run "$PROJECT_NAME:docker:push" --metadataFile="$metadata_file"
          digest="$(jq -er '."containerimage.digest" | strings' "$metadata_file")"
          echo "Published \`$repository@$digest\`" >> "$GITHUB_STEP_SUMMARY"
```

Run it from `main`, or another ref allowed by the `prod-cd` environment, after
any required approval. Replace `prod` with your environment name. The job:

- authenticates as App CD through OIDC, without registry credentials
- logs Docker in to the exact login server. `az acr login` is not used because
  it needs read access to the registry resource, which AcrPush does not grant
- pushes the `sha-<7>` and branch tags, plus `latest` on the default branch
- prints the immutable image reference in the job summary

## 5. Create the Container App

In a second Terraform change, add the Container App using the published digest.
`module.container_app_environment` stands for your existing Container App
Environment. The `name` is required here:
the module derives a container name from the image reference, and a digest
reference would produce an invalid one.

```hcl
module "payments_api" {
  source  = "pagopa-dx/azure-container-app/azurerm"
  version = "~> 9.0"

  environment                  = merge(local.environment, { app_name = "payments-api" })
  resource_group_name          = data.azurerm_resource_group.payments.name
  container_app_environment_id = module.container_app_environment.id

  user_assigned_identity_id = azurerm_user_assigned_identity.payments_api.id
  acr_registry              = azurerm_container_registry.payments.login_server

  containers = [
    {
      name  = "payments-api"
      image = "${azurerm_container_registry.payments.login_server}/payments/api@sha256:<digest-from-the-publish-run>"

      liveness_probe = {
        path = "/health"
      }
    },
  ]

  tags = local.tags

  depends_on = [azurerm_role_assignment.payments_api_acr_pull]
}
```

- `acr_registry` must match the registry host in the image name. The module
  configures the Container App to pull from it with `user_assigned_identity_id`.
- `depends_on` makes Terraform create the AcrPull assignment before the app.
  Role assignments can take a few minutes to propagate; if the first revision
  cannot pull the image, wait and apply again.
- The module ignores later image changes. After creation, the release workflow
  owns the image, so the digest above does not need updating.

## 6. Deploy with the release workflow

Opt in to ACR by setting `project_name`. The workflow reads the registry and
repository from the Nx project, so no registry, credential, or runtime input is
needed:

```yaml title=".github/workflows/deploy-payments-api.yaml"
name: Deploy payments-api

on:
  push:
    branches:
      - main
    paths:
      - apps/payments-api/**

jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/release-azure-containerapp-v1.yaml@main
    permissions:
      contents: read
      id-token: write
      attestations: write
      packages: write
    with:
      container_app: <container-app-name>
      resource_group_name: <resource-group-name>
      environment: prod
      project_name: payments-api
```

On each run, after any required approval, the release job logs in as App CD,
runs `docker:push`, and deploys the digest that this push reported. Rebuilding
the same commit cannot change the image of an existing revision. The workflow
does not build on pull request or merge queue events.

To deploy an image already in the registry without building, also set
`docker_image_tag`. Both `1.2.3` and an Nx release tag such as
`payments-api@1.2.3` select the image tag `1.2.3`. Tags are mutable, so prefer
the default build-and-deploy flow when you need an exact image.

See the
[workflow reference](./release-container-app.md#deploy-a-private-image-from-azure-container-registry)
for the full list of requirements and permissions.
