---
sidebar_position: 50
---

# Deploy Azure App Service and Function Apps

:::info Reusable Workflow

| Workflow                      | Version | Source                                                                                                                  |
| ----------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Release Azure App Service** | v1      | [`release-azure-appsvc-v1.yaml`](https://github.com/pagopa/dx/blob/main/.github/workflows/release-azure-appsvc-v1.yaml) |

:::

To deploy your application to Azure App Service or Function Apps, you can use
the `release-azure-appsvc` reusable workflow.

## Overview

This workflow builds your application using `turbo`, packages it into a zip
artifact, and deploys it to Azure App Service or Function Apps. If a `staging`
slot is available, it performs a blue-green deployment.

It also supports [canary deployment](#canary-deployments), allowing you to
redirect a percentage of traffic to the new deployment before swapping it with
the production slot.

## Requirements

- The repository must be a JavaScript monorepo, with
  [`Yarn`](https://yarnpkg.com/) or [`PNPM`](https://pnpm.io/) as package
  manager and [`turbo`](https://turborepo.com/docs) as build tool.
- The workspace being deployed must have a `build` script in its `package.json`
- The repository must have been initialized with the
  [azure-github-environment-bootstrap](https://registry.terraform.io/modules/pagopa-dx/azure-github-environment-bootstrap/azurerm/latest)
  module, which creates the required environment, permissions and roles to
  perform the deployment.

## Features

### Artifact building

This workflow builds the application and packages it into a zip artifact, which
contains the code and its dependencies stored in the `node_modules` folder, and
can be deployed to Azure App Service and Function Apps.

The build is performed using the `turbo build` command from the root of the
monorepo. The workspace being deployed must have a `build` script in its
`package.json` and be tracked in the `turbo.json` file.

_Example of `turbo.json` file:_

```json title="turbo.json"
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "inputs": ["src/**/*.ts"],
      "outputs": ["dist/**", "bin/**"]
    }
  }
}
```

#### Deploying Next.js apps

This worklow supports deploying Next.js apps in standalone mode. To make your
application deployable, you must set the `output: "standalone"` option in your
`next.config.ts` file.

```ts title="next.config.ts"
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // other Next.js configuration options
  // ...
};

export default nextConfig;
```

### Canary deployments

This workflow supports canary deployments by executing the `canary-monitor.sh`
script, which should be located in the root directory of your repository. After
deploying to the `staging` slot, this script will run to determine the
percentage of traffic that should be routed to the new deployment.

By default, when the `canary-monitor.sh` script is not present, the workflow
will route 100% of the traffic to the new deployment.

#### Enabling Canary Deployments

To enable canary deployments, you need to create a `canary-monitor.sh` script in
the root directory of your repository. This script should contain the logic to
determine the percentage of traffic to route to the new deployment.

The script will be called with the following arguments:

```bash
bash canary-monitor.sh <resource_group_name> <web_app_name> <current_percentage>
```

And it should return a JSON containing the new percentage of traffic to route
and a `delayMs` value to wait before the next check, like this:

```json
{
  "nextPercentage": 50,
  "delayMs": 60000
}
```

If the script returns a non-zero exit code, the workflow will stop and will
redirect all the traffic to the production slot, effectively rolling back the
deployment.

### Safe swapping

To avoid deploying non-healthy applications, the workflow requires the web app
to have set the following variables:

- `WEBSITE_SWAP_WARMUP_PING_PATH`: The path to ping to check if the app is
  healthy before swapping.
- `WEBSITE_SWAP_WARMUP_PING_STATUSES`: The HTTP status codes that are considered
  healthy (e.g., `200,202,204`).

If these variables are not set, the workflow will stop and will not deploy the
code, even to the `staging` slot.

These variables are set automatically by the DX
[`azure_app_service`](https://registry.terraform.io/modules/pagopa-dx/azure-app-service/azurerm/latest)
and
[`azure-function-app`](https://registry.terraform.io/modules/pagopa-dx/azure-function-app/azurerm/latest)
modules, so make sure to use their latest version.

### Usage

To use this workflow, invoke it from your own GitHub Actions workflow file.

```yaml title="deploy-my-app.yaml"
name: Deploy (my-app)

on:
  push:
    branches:
      - main

jobs:
  deploy_app:
    uses: pagopa/dx/.github/workflows/release-azure-appsvc-v1.yaml@main
    name: Deploy My App
    with:
      workspace_name: "my-app"
      environment: "app-prod"
      resource_group_name: "my-resource-group"
      web_app_name: "my-app-func-01"
```

#### Migration Guide

Configure required reviewers on the GitHub environment `${environment}-cd`
(for example, `app-prod-cd`) to require the approvals described below.

##### From `web_app_deploy.yaml` and `function_app_deploy.yaml`

1. Change the workflow reference to `release-azure-appsvc-v1.yaml`.
2. For Function Apps, rename `function_app_name` to `web_app_name`. Azure uses
   “web app” for both App Service and Function App resources.
3. Remove `use_staging_slot` and the legacy
   `auto_deploy_to_staging`/`disable_auto_staging_deploy` inputs. The new
   workflow detects whether a staging slot exists and no longer supports
   automatic approval.

When a `staging` slot exists, the workflow pauses for approval before deploying
to staging and again before swapping to production. Without a `staging` slot,
it pauses once before deploying directly to production. If your old caller set
`use_staging_slot: false` despite having a `staging` slot, migrating to v1
changes the deployment path: v1 uses the slot whenever it exists.

The migrated workflow call should look like this:

```yaml
deploy_app:
  uses: pagopa/dx/.github/workflows/release-azure-appsvc-v1.yaml@main
  name: Deploy My App
  with:
    workspace_name: "my-app"
    environment: "app-prod"
    resource_group_name: "my-resource-group"
    web_app_name: "my-app-func-01"
```

##### Keeping `web_app_deploy.yaml`

You can keep the existing workflow reference and `use_staging_slot` setting.
Remove `auto_deploy_to_staging` from `with` if present. The workflow still
accepts it for compatibility, but it no longer has any effect.

Previously, with staging enabled, the workflow deployed and swapped in one
job after a single approval. Setting `auto_deploy_to_staging: true` instead
auto-approved the staging job and left the swap for manual approval. Now
`use_staging_slot` determines the job layout:

- `true` (default): `deploy_staging` deploys to the `staging` slot after
  approval. Then `deploy_prod` waits for a separate approval before swapping
  staging into production.
- `false`: `deploy_prod` waits for one approval and deploys directly to
  production. It skips both staging and the swap.

```yaml
deploy_app:
  uses: pagopa/dx/.github/workflows/web_app_deploy.yaml@main
  name: Deploy My App
  with:
    workspace_name: "my-app"
    environment: "app-prod"
    resource_group_name: "my-resource-group"
    web_app_name: "my-app-web-01"
    use_staging_slot: true
```
