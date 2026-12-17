---
sidebar_position: 2
sidebar_label: Private Images on Azure Container Registry
---

# Publishing Private Images to Azure Container Registry

This guide walks through running an Azure Container App from a private image in
Azure Container Registry (ACR), end to end:

1. create the registry with Terraform
2. configure the Nx project to publish to the registry
3. create the Container App with a public bootstrap image and let its identity
   pull from the registry
4. let the
   [Release Azure Container App workflow](./release-container-app.md#deploy-a-private-image-from-azure-container-registry)
   build, publish, and deploy every version, starting with the first one

The workflow reference describes the inputs and the exact behavior of ACR mode.
This page covers the setup around it.

:::info Private means authenticated

An image is private because pulling it requires an Entra ID identity with a
registry role, not because the registry is unreachable from the internet. The
setup below keeps the registry's public endpoint, disables anonymous pull and
the admin user, and authenticates every push and pull with a managed identity.

:::

## Prerequisites

- An Nx workspace managed with pnpm that uses
  [`@pagopa/nx-docker`](../../containers/nx-docker-release.md) and has a
  `Dockerfile` for the application.
- A DX environment bootstrapped with `azure_github_environment_bootstrap`, so
  the repository has the `<environment>-cd` GitHub environment, with core
  infrastructure on a version that supports publishing to ACR.
- A Container App Environment for the application.

## 1. How access works

Two managed identities access the registry, and no registry credentials are
stored anywhere:

- the identity behind the `<environment>-cd` GitHub environment, which the
  workflows already use to deploy, can **push** images to registries in the
  application's resource groups
- the Container App's system-assigned identity can **pull** images from this
  registry, once you grant it AcrPull below

So create the registry in the application's resource group, or in one listed
in the bootstrap's `additional_resource_group_ids`. Because any job running in
`<environment>-cd` can push, keep that environment limited to trusted branches,
such as `main`.

## 2. Create the registry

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

Then add the registry:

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

output "acr_login_server" {
  value = azurerm_container_registry.payments.login_server
}
```

Why these settings:

- **`role_assignment_mode = "LegacyRegistryPermissions"`** is shown as **RBAC
  Registry Permissions** in the Azure portal. It is the `azurerm` default; set
  it explicitly so the intent is visible. In **RBAC Registry + ABAC Repository
  Permissions** mode, Azure ignores the registry-wide roles that DX uses, so
  both the workflows and the Container App would lose access.
- **`admin_enabled = false`** and **`anonymous_pull_enabled = false`** keep
  managed identities as the only way in.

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

## 4. Create the Container App

Add the Container App with a public bootstrap image, and grant its
system-assigned identity AcrPull on the registry.
`module.container_app_environment` stands for your existing Container App
Environment.

```hcl
module "payments_api" {
  source  = "pagopa-dx/azure-container-app/azurerm"
  version = "~> 9.0"

  environment                  = merge(local.environment, { app_name = "payments-api" })
  resource_group_name          = data.azurerm_resource_group.payments.name
  container_app_environment_id = module.container_app_environment.id

  acr_registry = azurerm_container_registry.payments.login_server

  containers = [
    {
      name  = "payments-api"
      image = "mcr.microsoft.com/k8se/quickstart:latest"

      liveness_probe = {
        path = "/health"
      }
    },
  ]

  tags = local.tags
}

resource "azurerm_role_assignment" "payments_api_acr_pull" {
  scope                = azurerm_container_registry.payments.id
  role_definition_name = "AcrPull"
  principal_id         = module.payments_api.principal_id
  principal_type       = "ServicePrincipal"
}
```

- With `acr_registry` set, the module configures the Container App to pull from
  the registry with its system-assigned identity. **AcrPull on the registry** is
  the narrowest scope that registry permissions mode supports.
- The system-assigned identity exists only after the app, so the first revision
  cannot use a private image. It runs the public bootstrap image instead. If
  the bootstrap image listens on a different port than your application, that
  revision may be unhealthy; the first deployment below still replaces it.
- The module ignores later image changes, so Terraform does not revert the
  image after the release workflow deploys.
- Role assignments can take a few minutes to propagate. Wait before the first
  deployment; if the new revision cannot pull the image, run the workflow
  again.

## 5. Deploy with the release workflow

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

On each run, after any required approval, the release job logs in to Azure,
runs `docker:push`, and deploys the digest that this push reported. The first
run replaces the bootstrap image with your private image. Rebuilding
the same commit cannot change the image of an existing revision. The workflow
does not build on pull request or merge queue events.

To deploy an image already in the registry without building, also set
`docker_image_tag`. Both `1.2.3` and an Nx release tag such as
`payments-api@1.2.3` select the image tag `1.2.3`. Tags are mutable, so prefer
the default build-and-deploy flow when you need an exact image.

See the
[workflow reference](./release-container-app.md#deploy-a-private-image-from-azure-container-registry)
for the full list of requirements and permissions.
