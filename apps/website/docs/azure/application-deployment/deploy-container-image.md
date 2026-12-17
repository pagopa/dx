---
sidebar_position: 3
---

# Deploy a versioned container image with Nx

Use [`deploy-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/deploy-v1.yaml)
after [publishing the image with Nx](../../containers/nx-docker-release.md).
The workflow reads the application's deployment targets from
`metadata.pagopa-dx.targetResources` and stages the image before rolling it out.

For a Container App, add the following metadata to the Nx project configuration
(`project.json`, or under `nx` in `package.json`). Replace the name and resource
group with the actual Azure resource names.

```json
{
  "metadata": {
    "pagopa-dx": {
      "targetResources": [
        {
          "type": "Microsoft.App/containerApps",
          "name": "<container-app-name>",
          "resourceGroupName": "<resource-group-name>"
        }
      ]
    }
  }
}
```

```yaml
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/deploy-v1.yaml@main
    permissions:
      contents: read
      packages: read
      id-token: write
    secrets: inherit
    with:
      project_name: payments-api
      version: "1.2.3"
      environment: app-prod-cd
```

`deploy-v1.yaml` declares no secrets, so the caller must use `secrets: inherit`
to forward the `ARM_*` secrets of the deployment environment. This differs from
`release-v2.yaml`, where ACR callers pass the `ARM_*` secrets by name.

`version` is the published image tag and defaults to `latest`. Prefer a release
version so all staging targets select the same release. For GHCR, the workflow
verifies the tag on a GitHub-hosted runner using its GitHub token. For Azure
Container Registry (ACR), a single job on the self-hosted `<env>` runner
resolves the tag to its digest once, after App CD signs in to Azure, and every
target is staged with that same `image@digest`, even if the tag moves during
the run. Rollout receives the same value and promotes the revision staged with
it. It resolves the digest with `az acr manifest show-metadata`, which is a preview
Azure CLI command. It reads the registry resource through Azure Resource
Manager, so the registry must be in the subscription App CD signs in to.
Both the runner and the workload must be able to reach the registry.

For registries in "RBAC Registry + ABAC Repository Permissions" mode, App CD
verifies the image with the repository-scoped
**Container Registry Repository Writer** role that the DX GitHub environment
bootstrap (`~> 8.0`, with azurerm >= 4.60) grants through
`container_registry_id`, or with
**Container Registry Repository Reader** when it deploys from an environment
that does not publish. `Contributor`, `AcrPush`, and `AcrPull` grant no image
access in that mode. For `azure_container_app`, configure `acr_registry` and grant a
repository-scoped **Container Registry Repository Reader** role to the identity
the module pulls with: the identity in `user_assigned_identity_id` when it is
set, otherwise the Container App's system-assigned identity. Provision an initial
pullable image. The workflow stages from an existing revision and requires
multiple revision mode. For Linux App Service or Function Apps, grant pull
access (the repository Reader role in ABAC mode) for both production and the
`staging` slot before deploying. The
deploy action does not change registry authentication.
