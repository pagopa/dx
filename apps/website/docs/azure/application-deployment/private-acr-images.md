---
sidebar_position: 2
sidebar_label: Private Images on Azure Container Registry
---

# Publishing Private Images to Azure Container Registry

This guide walks through running an Azure Container App from a private image in
Azure Container Registry (ACR), end to end:

1. get the registry from DX core infrastructure, or create it
2. let the release workflow push and the Container App pull, each limited to
   the app's repositories
3. configure the Nx project to publish to the registry
4. create the Container App with a public bootstrap image
5. publish a versioned image with Nx Release and deploy it with `deploy-v1.yaml`

:::info Private means authenticated

An image is private because pulling it requires an Entra ID identity with a
repository role, not because the registry is unreachable from the internet. The
registry keeps its public endpoint, disables anonymous pull and the admin user,
and authenticates every push and pull with a managed identity.

:::

:::warning Not yet validated on Azure

The registry and role assignment modules are covered by Terraform tests only.
Before relying on this setup in production, check in a real subscription that a
push outside the granted repositories is denied and that a Container App pulls
with its system-assigned identity.

:::

## Prerequisites

- An Nx workspace managed with pnpm that uses
  [`@pagopa/nx-docker`](../../containers/nx-docker-release.md) and has a
  `Dockerfile` for the application.
- A DX environment bootstrapped with `azure_github_environment_bootstrap`, so
  the repository has the `<environment>-cd` GitHub environment and its App CD
  identity.
- A Container App Environment for the application.

## 1. Get the registry

`azure_core_infra` creates a Premium registry in the common resource group of
every core state and exposes it in the `container_registry` output, with `id`,
`name`, `resource_group_name`, and `login_server`. If you use DX core
infrastructure, upgrade it to a version that includes the registry, then read
it in your application's configuration through
[`azure_core_values_exporter`](https://registry.terraform.io/modules/pagopa-dx/azure-core-values-exporter/azurerm/latest),
as in the examples below. You don't need to create a registry.

Repositories without DX core infrastructure, such as `io-infra`, create it with
the
[`azure_container_registry`](https://registry.terraform.io/modules/pagopa-dx/azure-container-registry/azurerm/latest)
module, the same one core uses:

```hcl
module "container_registry" {
  source  = "pagopa-dx/azure-container-registry/azurerm"
  version = "~> 0.1"

  environment = {
    prefix          = "io"
    env_short       = "p"
    location        = "italynorth"
    app_name        = "images"
    instance_number = "01"
  }

  resource_group_name = azurerm_resource_group.shared.name
  tags                = local.tags
}

output "container_registry" {
  value = {
    id           = module.container_registry.id
    login_server = module.container_registry.login_server
  }
}
```

Each core state, or each instance of the module, is one registry. Premium has a
fixed monthly cost, so with one core state per environment you pay for one
registry per environment. Applications publish to and deploy from the registry
in the subscription where App CD signs in, as explained in
[step 5](#5-publish-and-deploy-a-versioned-image).

The registry has admin user and anonymous pull disabled, and uses **ABAC
repository permissions**: access is granted per repository instead of on the
whole registry, with the roles shown in step 2.

Without core, pass the `id` and `login_server` outputs to the states that need
them through remote state, data sources, or variables. Always use `login_server` as the
image host: some registries have a DNS hash in it, such as
`iopitnimagescr01-abc123.azurecr.io`, which you cannot derive from the name.

### Network reachability

The registry keeps its public endpoint, protected by authentication.
`release-v2.yaml` runs on a GitHub-hosted runner, so it must reach that
endpoint. For a private-endpoint-only registry, publish from a caller-managed
workflow on a self-hosted runner with network access to the registry. The
self-hosted staging runner used by `deploy-v1.yaml` and the Container App must
also reach the registry.

## 2. Grant repository access

Give each application its own repository prefix, such as `payments/`, and grant
each identity only that prefix with the `container_registry` input of
[`azure_role_assignments`](https://registry.terraform.io/modules/pagopa-dx/azure-role-assignments/azurerm/latest):

| Identity                                      | Role     | Allows                    |
| --------------------------------------------- | -------- | ------------------------- |
| App CD identity of the `<environment>-cd` env | `writer` | push and pull `payments/` |
| The Container App's system-assigned identity  | `reader` | pull `payments/`          |

Add the publisher assignment where the bootstrap is managed. The examples in
this guide read the registry from DX core infrastructure:

```hcl
module "azure_core_values" {
  source  = "pagopa-dx/azure-core-values-exporter/azurerm"
  version = "~> 3.0"

  core_state = local.core_state
}

locals {
  container_registry       = module.azure_core_values.container_registry
  registry_subscription_id = "<registry subscription ID>"
}
```

Without core, set `local.container_registry` to an object with the registry's
`id` and `login_server` instead. The registry ID must be known at plan time,
so don't take it from a resource created in the same apply.

With core, `module.azure_core_values.container_registry` is `null` until the
core state has been upgraded and applied, so apply core first.

```hcl
module "app_cd_registry_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id    = module.bootstrap.identities.app.cd.principal_id
  subscription_id = local.registry_subscription_id

  container_registry = [{
    id                  = local.container_registry.id
    role                = "writer"
    repository_prefixes = ["payments/"]
    description         = "Publish and verify payments images"
  }]
}
```

Any job running
in `<environment>-cd` can push to `payments/`, so keep that environment limited
to trusted branches, such as `main`. The Container App's assignment is shown in
[step 4](#4-create-the-container-app).

## 3. Configure the Nx project

Set the registry for each project that publishes to ACR, with the exact
`login_server`, and give each app its own repository under the prefix granted in
step 2. In `package.json`:

```json
{
  "name": "payments-api",
  "nx": {
    "release": {
      "docker": {
        "registryUrl": "iopitnimagescr01-abc123.azurecr.io",
        "repositoryName": "payments/api"
      }
    }
  }
}
```

In `project.json`, set the same keys under `release.docker`. Projects without
their own `registryUrl` use `release.docker.registryUrl` from `nx.json`, then
`ghcr.io`, so apps publishing to GHCR and to ACR can live in the same
repository. See [Release Docker images with Nx](../../containers/nx-docker-release.md#publish-and-deploy-private-images-from-azure-container-registry)
for the full configuration. Check that the resolved `docker:push` target points
to the registry:

```bash
pnpm nx show project payments-api --json | jq -r '.targets["docker:push"].options.imageName'
```

## 4. Create the Container App

Create the Container App with a public bootstrap image, then grant its
system-assigned identity `reader` on the app's repositories.
`module.container_app_environment` stands for your existing Container App
Environment.

```hcl
module "payments_api" {
  source  = "pagopa-dx/azure-container-app/azurerm"
  version = "~> 9.0"

  environment                  = merge(local.environment, { app_name = "payments-api" })
  resource_group_name          = data.azurerm_resource_group.payments.name
  container_app_environment_id = module.container_app_environment.id

  acr_registry        = local.container_registry.login_server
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

module "payments_api_registry_roles" {
  source  = "pagopa-dx/azure-role-assignments/azurerm"
  version = "~> 5.1"

  principal_id    = module.payments_api.principal_id
  subscription_id = local.registry_subscription_id

  container_registry = [{
    id                  = local.container_registry.id
    role                = "reader"
    repository_prefixes = ["payments/"]
    description         = "Pull payments-api images"
  }]
}
```

- With `acr_registry` set, the module pulls from the registry with the
  Container App's system-assigned identity.
- That identity exists only after the app, so start with a public bootstrap
  image compatible with the app's ingress port and probes; this example uses
  port 80 for both. `Incremental` enables multiple revision mode: the deploy
  workflow needs a ready revision receiving 100% of traffic before it can
  stage the new image.
- The module ignores later image changes, so Terraform does not revert the
  image after a deployment.
- Role assignments can take a few minutes to propagate. Wait before the first
  deployment; if the new revision cannot pull the image, run the workflow
  again.

## 5. Publish and deploy a versioned image

Call [`release-v2.yaml`](../../pipelines/nx-release.md) with `environment` set
to the App CD environment, and pass its `ARM_*` secrets by name next to the
GitHub App secrets:

```yaml
jobs:
  release:
    uses: pagopa/dx/.github/workflows/release-v2.yaml@main
    permissions:
      contents: write
      id-token: write
      packages: write
      pull-requests: write
    with:
      environment: app-prod-cd
    secrets:
      app-client-id: ${{ secrets.GH_APP_CLIENT_ID }}
      app-private-key: ${{ secrets.GH_APP_KEY }}
      ARM_CLIENT_ID: ${{ secrets.ARM_CLIENT_ID }}
      ARM_TENANT_ID: ${{ secrets.ARM_TENANT_ID }}
      ARM_SUBSCRIPTION_ID: ${{ secrets.ARM_SUBSCRIPTION_ID }}
```

The values come from the `app-prod-cd` environment, where the DX bootstrap
already sets them; GitHub requires the caller to pass environment secrets to a
reusable workflow even though the release job runs in that environment. There
is no input to enable ACR: the workflow logs in when a project being released
publishes to an `*.azurecr.io` registry. Callers that publish only to GHCR or
npm don't pass the `ARM_*` secrets. If they are missing when an ACR project is
released, the workflow fails with an explicit error.

When it publishes, the workflow signs in with App CD and runs `az acr login`
once for each distinct ACR used by the projects being released, then signs out
of Azure before Nx Release builds and pushes the images. It logs out of the
registries at the end of the job. `@pagopa/nx-docker` has no registry
authentication of its own.

`az acr login` finds the registry through Azure Resource Manager in the App CD
subscription, so the registry must be in the subscription of
`ARM_SUBSCRIPTION_ID`. The bootstrap already gives App CD `Reader` on that
subscription, so no extra registry role is needed.

Once the version tag is available, follow
[Deploy a versioned container image with Nx](./deploy-container-image.md).
Set `project_name` to `payments-api`, `version` to the published tag (for
example, `1.2.3`), and `environment` to the App CD environment. The self-hosted
staging runner signs in with App CD, resolves the tag's digest, and deploys
the image by digest. When the deploy environment is the one that publishes, the
`writer` role from step 2 also covers this check. To deploy from another App CD
environment, grant that environment's App CD `reader` on the same prefix; its
subscription must also contain the registry. The first rollout replaces the
bootstrap revision without changing the app's registry authentication.

### Known limitations

- The setup has not been tested end to end on Azure yet.
- The release and deploy workflows find the registry only in the subscription
  App CD signs in to. Environments in other subscriptions cannot publish to or
  deploy from that registry with these workflows, although their
  workloads can still pull from it with a `reader` assignment.
- The registry login stays in the runner's Docker configuration until the end
  of the job, so any Nx code running during publishing can read it.
