---
sidebar_position: 1
sidebar_label: Deploying App to Azure Container App
---

# Deploying Apps to Azure Container App

:::info Reusable Workflow

| Workflow                        | Version | Source                                                                                                                              |
| ------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Release Azure Container App** | v1      | [`release-azure-containerapp-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-containerapp-v1.yaml) |

:::

This documentation covers the Container App Release reusable workflow.

## How It Works

The workflow performs the following steps:

1. If no `docker_image_tag` is supplied, build and push the image. The default
   GHCR build uses `docker-build-push` before release. For ACR, the workflow
   runs the Nx project's `docker:push` target after Azure login in the
   `<environment>-cd` release job
2. Determine the Container App’s
   [revision mode](https://learn.microsoft.com/en-us/azure/container-apps/revisions#revision-modes):
   **Single** or **Multiple**
3. In **Single** mode, deploy the new image; Azure automatically routes 100% of
   traffic to the new revision when it is ready
4. In **Multiple** mode (canary rollout):
   1. Copy the current active revision with the updated image. If Azure returns
      an existing inactive candidate from a previous attempt, reactivate it
      before waiting for readiness. Keep current revision traffic at 100% and
      candidate traffic at 0%
   2. Wait until the new revision reports **Healthy** status for the app
      (according to configured probes)
   3. Assign the stable `staging` revision label for testing the candidate
   4. To implement a canary deployment, you can set up
      [a custom script](#implementing-a-canary-test-script) within your pipeline
      that guides the deployment process using its output, in JSON format (more
      details below):
      - Use a `swap` flag to cut over immediately (100% traffic to new revision)
      - Use `nextPercentage` and `afterMs` to schedule gradual rollouts
   5. If no script is provided, perform a full switch (100% to new revision)
5. After successful switch, deactivate the old revision and remove `staging`
6. In **Multiple** mode, failures restore traffic to the current revision and
   deactivate the candidate only if it is still active. Cleanup is skipped if no
   distinct candidate was identified

```mermaid
flowchart TD
    Start([Trigger]) --> Build{"Building for GHCR?"}
    Build -->|Yes| PublishGHCR["Build and push to GHCR"]
    Build -->|No| ReleaseGate{"Manual approval required?"}
    PublishGHCR -->|Success| ReleaseGate
    PublishGHCR -->|Failure| Failed([Workflow failed])
    ReleaseGate -->|Yes| ReleaseApproval["Approve deployment"]

    subgraph Revision["Deploy revision - release job"]
        ReleaseGate -->|No| ACR{"Building for ACR?"}
        ReleaseApproval --> ACR
        ACR -->|Yes| PublishACR["Log in to Azure and ACR; run Nx docker:push"]
        ACR -->|No| Resolve["Resolve deployment image"]
        PublishACR -->|Success| Resolve
        PublishACR -->|Failure| Failed
        Resolve --> Login["Log in to Azure for deployment"]
        Login --> Prepare["Read Single or Multiple revision mode"]
        Prepare --> Current["Get Container App newest ACTIVE revision"]
        Current --> Copy["Copy its template replacing the image"]
        Copy --> Same{"Candidate equals<br/>current active revision?"}

        Same -->|Yes| NoOp([Successful no-op])
        Same -->|No| Mode{"Container App revision mode?"}

        Mode -->|Multiple| Inspect{"Is the candidate inactive?"}
        Inspect -->|Yes| Activate["Explicitly activate the existing revision"]
        Inspect -->|No| Traffic
        Activate --> Traffic["Keep current revision at 100% traffic<br/>Candidate at 0%"]

        Mode -->|Single| Wait
        Traffic --> Wait["Wait for candidate to become Healthy"]
        Wait --> Healthy{"Healthy before timeout?"}
        Healthy -->|No| ReleaseFailure
        Healthy -->|Yes| ReadyMode{"Revision mode?"}

        ReadyMode -->|Single| SingleDone([Complete])
        ReadyMode -->|Multiple| Label["Assign staging label to candidate"]
    end

    subgraph Promotion["Promote revision - swap job, (multiple mode only)"]
        Label -->|No| SwapGate{"Manual approval required?"}
        SwapGate -->|Yes| SwapApproval["Approve promotion"]

        SwapGate -->|No| Canary{"Canary script available?"}
        SwapApproval --> Canary
        Canary -->|Yes| Incremental["Promote traffic incrementally"]
        Canary -->|No| Direct["Set latest revision traffic to 100%"]
        Incremental --> RolloutOK{"Rollout succeeded?"}
        Direct --> RolloutOK
        RolloutOK -->|No| SwapFailure
        RolloutOK -->|Yes| Finish["Remove staging label<br/>Deactivate old revision"]
        Finish --> Done([Deployment complete])
        Finish -.->|Command failure| SwapFailure
    end

    subgraph Recovery["Failure handling"]
        ReleaseFailure["Release timeout or command failure"]
        ReleaseFailure --> CanClean{"Multiple mode and<br/>valid, distinct candidate identified?"}
        CanClean -->|No| Failed
        CanClean -->|Yes| Restore

        SwapFailure["Swap job failure"] --> Restore

        Restore["Restore current revision traffic to 100%"]
        Restore --> Active{"Is candidate still active?"}
        Active -->|Yes| Deactivate["Deactivate candidate"]
        Active -->|No| Failed
        Deactivate --> Failed
    end

    Copy -.->|Command failure| ReleaseFailure
    Activate -.->|Command failure| ReleaseFailure
    Label -.->|Command failure| ReleaseFailure
```

### Staging URL

In **Multiple** mode, test the healthy candidate at this stable URL, even when
it receives 0% of application traffic:

```text
https://my-app---staging.example.azurecontainerapps.io
```

The app URL remains the production endpoint. After a successful rollout and old
revision deactivation, the workflow removes the `staging` endpoint.

**Single** mode is unchanged: Azure switches traffic as soon as the new revision
is ready, so there is no pre-promotion testing window for a staging label.

### Implementing a Canary Test Script

For canary deployments, add a TypeScript (`npm`, `yarn` or `pnpm`) script to
test the new version and drive workflow behaviour. This script can check the
results of integration tests and/or monitoring metrics before outputting a
payload that influence the workflow.

The following schemas for the script output are supported:

```json
{
  "swap": true
}
```

Output such payload to immediate cutover to the new version:

- `swap`: when `true`, switches all traffic to the new revision immediately.

Instead, for gradual rollout output:

```json
{
  "nextPercentage": 50,
  "afterMs": 30000
}
```

- `nextPercentage`: percentage of users traffic that will flow to the new
  revision in the next iteration of the script.
- `afterMs`: delay in milliseconds before moving to the next iteration.

## Usage

```yaml
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/release-azure-containerapp-v1.yaml@main
    with:
      container_app: <app-name>
      resource_group_name: <resource-group>
      environment: <environment>
      docker_image_description: "<image-description>"
```

### Deploy a private image from Azure Container Registry

Set `project_name` to opt in to ACR. The caller must be a pnpm Nx workspace
using `@pagopa/nx-docker` with per-project registry and `docker:push`
`--metadataFile` support. The workflow reads the registry and repository from
the resolved `docker:push` target's `options.imageName`; it does not use the
workflow's `docker_image_*`, `dockerfile_*`, `build_args`, or `build_platforms`
inputs for the Nx build. Configure build options on the Nx project instead.

Set the registry to the exact Azure public-cloud `loginServer`, including its
DNS name label hash if present, with no scheme or path. Use a distinct
`repositoryName` per application (for example `payments/api` and
`payments/worker`). For a project with a `package.json`:

```json
{
  "name": "payments-api",
  "nx": {
    "docker": { "registry": "myregistry-abc123.azurecr.io" },
    "release": { "docker": { "repositoryName": "payments/api" } }
  }
}
```

In a Docker-only `project.json`, set `metadata.docker.registry` and
`metadata.docker.repositoryName` instead.

Before deploying:

1. Provision the registry first. You can define it in the caller repository's
   `infra/resources/`, in the environment's main resource group or in one of its
   `additional_resource_group_ids`. Use standard registry RBAC, not repository
   ABAC.
2. For build-and-deploy, upgrade and re-apply the core infrastructure in each
   subscription so the `DX App CD Resource Groups` custom role includes
   **AcrPush**. The App CD managed identity then inherits AcrPush on every
   registry in the resource groups assigned to it, not only on this registry.
   Separate image repositories prevent naming collisions; they do not isolate
   that identity's access.
3. Give the Container App's runtime user-assigned managed identity **AcrPull**
   on the registry. In `azure_container_app`, pass its resource ID as
   `user_assigned_identity_id` and the registry login server as `acr_registry`.
   Set the initial image to an image and tag that already exist and that the
   runtime identity can pull. The release workflow copies a current active
   revision; it does not create the first revision.
4. Configure `<environment>-cd` with OIDC and restrict it to trusted deployment
   refs. Give the workflow's GitHub token read access to any GitHub Packages
   dependencies used during Nx workspace setup. A build-and-deploy waits for any
   required approval before pushing, and does not run on pull request or merge
   queue events. Ensure the release runner can resolve and reach the registry to
   push, and the Container App environment can reach it to pull. The workflow
   uses a GitHub-hosted runner; a registry reachable only over a private
   endpoint is not reachable from that runner without private networking.

```yaml
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/release-azure-containerapp-v1.yaml@main
    permissions:
      contents: read
      id-token: write
      attestations: write
      packages: write
    with:
      container_app: <app-name>
      resource_group_name: <resource-group>
      environment: <environment>
      project_name: payments-api
```

The reusable workflow includes a GHCR build job that declares `packages: write`
and `attestations: write`; the example grants them at the caller boundary even
though that job is skipped in ACR mode. ACR authentication uses only the
federated App CD identity.

The ACR build still publishes the `sha-<7>` commit tag for discovery, but
deploys the digest reported by that build. Rebuilding the same commit cannot
change the image referenced by an existing revision. For either registry, set
`docker_image_tag` to deploy a prebuilt image without building or publishing. In
ACR mode, `project_name` is still needed to resolve the image repository. A
plain tag such as `1.2.3` and an Nx release tag such as `payments-api@1.2.3`
both select the image tag `1.2.3`.
