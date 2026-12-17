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
4. publish a versioned image with Nx Release and deploy it with `deploy-v1.yaml`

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

The GitHub-hosted runner in `release-v2.yaml` needs to reach the authenticated
public endpoint. For a private-endpoint-only registry, use a caller-managed
publishing workflow on a self-hosted runner with network access to ACR. The
self-hosted staging runner and the Container App must also be able to reach
the registry.

## 3. Configure the Nx project

Set the login server as the project's Docker registry and give the app its own
`repositoryName`. Follow the
[Nx Docker ACR setup](../../containers/nx-docker-release.md#publish-and-deploy-private-images-from-azure-container-registry)
for the exact configuration. Several apps can share this registry, and apps
publishing to GHCR can live in the same repository. Use one image repository per
app to avoid tag collisions, not to isolate access. For the `payments-api`
example, check that the resolved `docker:push` target points to
`<login server>/payments/api`:

```bash
pnpm nx show project payments-api --json | jq -r '.targets["docker:push"].options.imageName'
```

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

  acr_registry        = azurerm_container_registry.payments.login_server
  deployment_strategy = "Incremental"
  container_port      = 80

  containers = [
    {
      name  = "payments-api"
      image = "mcr.microsoft.com/k8se/quickstart:latest"

      liveness_probe = {
        path = "/"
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
- The system-assigned identity exists only after the app, so start with a
  public bootstrap image. Choose a bootstrap image compatible with the app's
  ingress port and probes; this example uses port 80 for both images.
  `Incremental` enables multiple revision mode. The deploy workflow needs a
  ready revision that receives 100% of traffic before it can stage the new
  image.
- The module ignores later image changes, so Terraform does not revert the
  image after the release workflow deploys.
- Role assignments can take a few minutes to propagate. Wait before the first
  deployment; if the new revision cannot pull the image, run the workflow
  again.

## 5. Publish and deploy a versioned image

Publish a release with [`release-v2.yaml`](../../pipelines/nx-release.md),
passing the `ARM_*` secrets as described in the
[Nx Docker ACR setup](../../containers/nx-docker-release.md#publish-and-deploy-private-images-from-azure-container-registry).
The workflow signs in to Azure with App CD OIDC, then requests a short-lived
ACR token in a separate step. `@pagopa/nx-docker` receives that token and uses
it to push the image. No separate image push is needed
to create the app.

Once the version tag is available, follow
[Deploy a versioned container image with Nx](./deploy-container-image.md).
Set `project_name` to `payments-api`, `version` to the published image tag
(for example, `1.2.3`), and `environment` to the App CD environment. The
staging runner verifies the tag after signing in to Azure and deploys the
resolved digest. The first successful rollout replaces the bootstrap revision
without changing the app's registry authentication.
