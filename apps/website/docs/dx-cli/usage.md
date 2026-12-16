---
title: Command Reference
sidebar_position: 2
description: Usage, examples, and options for dx init and dx add environment.
---

# Command Reference

Use the DX CLI to initialize a workspace or add an Azure deployment environment.
See [Installation](./requirements.md) for prerequisites.

## `dx init` {#init--initialize-resources}

Scaffold a new DX monorepo and optionally publish it to GitHub.

**Usage:**

```bash
npx @pagopa/dx-cli init [options]
```

Run this command from the directory where you want to create the repository.

### Options

Defaults in the table include values offered by interactive prompts.

| Option          | Type                | Description                                                                                                               | Default  |
| --------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------- |
| `--code-owner`  | string (repeatable) | A GitHub user (`@username`) or team (`@organization/team`). Supply at least one for an organization repository.           |          |
| `--description` | string              | A short description of the project. Leave the description prompt blank to skip it.                                        |          |
| `--name`        | string              | The repository name. Use lowercase letters and hyphens, for example `eng-myteam-myproject`.                               |          |
| `--owner`       | string              | The GitHub organization or personal account that will own the repository.                                                 | `pagopa` |
| `--publish`     | boolean             | Publish to GitHub without prompting. If omitted, the CLI asks interactively and skips publication in CI or without a TTY. |          |

## `dx add environment` {#environment}

Add an Azure deployment environment to an existing DX workspace.

**Usage:**

```bash
npx @pagopa/dx-cli add environment [options]
```

Run this command from inside the GitHub repository. Azure is the only supported
cloud provider.

### Options

Defaults in the table include values offered by interactive prompts.

| Option                             | Type                | Description                                                                                                                   | Default                        |
| ---------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `--account`                        | string (repeatable) | Azure subscription ID. Select at least one subscription belonging to your product.                                            |                                |
| `--cost-center`                    | string              | PagoPA cost center tag.                                                                                                       | `TS000 - TECNOLOGIA & SERVIZI` |
| `--domain`                         | string              | Project domain, for example `payments`. Use 3–15 lowercase letters, digits, or single hyphens between letters or digits.      |                                |
| `--gh-app-runner-client-id`        | string              | GitHub Runner App Client ID.                                                                                                  |                                |
| `--gh-app-runner-id`               | string              | GitHub Runner App ID.                                                                                                         |                                |
| `--gh-app-runner-installation-id`  | string              | GitHub Runner App installation ID.                                                                                            |                                |
| `--gh-app-runner-private-key-path` | string              | Path to the local `.pem` file containing the Runner App private key.                                                          |                                |
| `--location`                       | string (repeatable) | Azure region per selected subscription, in `subscription-id=region` format. Regions: `italynorth` or `westeurope`.            | `italynorth`                   |
| `--name`                           | string              | Environment name: `dev`, `uat`, `prod`, or a tenant-qualified name such as `ced-prod` or `cgn-dev`.                           | `prod`                         |
| `--owner`                          | string              | Team or person responsible for the environment. Required; pass this option in CI.                                             |                                |
| `--prefix`                         | string              | Azure resource prefix (2–4 characters). Use the prefix already in use for your product, for example `dx`, `io`, or `pn`.      |                                |
| `--yes`, `-y`                      | boolean             | Confirm environment initialization and first repository state placement without prompting. Does not select a backend account. |                                |

## FAQ

### What are a workspace and an environment?

A **workspace** is the DX-compliant Git repository created by `dx init`. It
contains the project structure, shared tooling, and repository-level
configuration.

An **environment** is a deployment target added to that workspace with
`dx add environment`. It identifies a cloud deployment context, such as `dev`,
`uat`, or `prod`, and has its own infrastructure configuration and GitHub
environment. A tenant-qualified name such as `ced-prod` identifies a
tenant-specific production environment.

### What permissions do I need to run `dx init`?

- **For local scaffolding:** Sign in to GitHub with a token that can read the DX
  packages and has the `read:packages` scope. If you select organization teams
  as code owners, the token must also be able to read those teams (for example,
  with `read:org`). No Azure access is required.
- **To publish to GitHub:** You must be allowed to create and configure a
  repository in the selected account or organization, push the scaffold, and
  open a pull request. If you push over HTTPS, the GitHub token also needs the
  `workflow` scope because the scaffold includes GitHub Actions workflows.

See [Installation](./requirements.md) for GitHub sign-in instructions.

### What permissions do I need to run `dx add environment`?

- **GitHub:** Sign in as a repository admin (or the owner of a personal
  repository) so the CLI can configure GitHub environments and their secrets.
- **Azure:** Sign in with `az login`. If the environment needs initialization,
  the CLI checks for **Owner** and **Key Vault Secrets Officer** at the
  subscription scope in each selected subscription. If the environment is
  already initialized, the CLI skips that check, but you still need access to
  update federated credentials on the bootstrapper managed identities.
- **Terraform state:** You need **Storage Blob Data Contributor** on the
  containers the CLI writes to. If the grant is missing, the CLI can add it
  only if your Azure account is allowed to assign roles there.
- **Runner App credentials:** To reuse credentials from the environment's Key
  Vault, you need permission to read its secrets (for example,
  **Key Vault Secrets User**). Otherwise, get the credentials from a
  [GitHub App administrator](../monorepository-setup.mdx#step-2--retrieve-the-required-values).

The `validate-v2` workflow plans `infra/repository` using the Azure managed
identity for the `bootstrapper-prod-ci` GitHub environment. If repository state
is stored outside the production subscription, ask the destination subscription
owner to grant that identity **Storage Blob Data Contributor** on the repository
state container if it doesn't already have access. Verify the grant with a CI
plan for `infra/repository`. A successful local `dx add environment` verifies
your Azure account's access, not the CI identity's.

### How do I add an environment for another tenant?

Use a tenant-qualified name when one monorepo needs separate deployment
environments for different tenants or product scopes. Replace
`YOUR_SUBSCRIPTION_ID` with an Azure subscription ID; the CLI prompts for any
remaining inputs.

```bash
subscription_id=YOUR_SUBSCRIPTION_ID
npx @pagopa/dx-cli add environment \
  --name ced-prod \
  --prefix ced \
  --account "$subscription_id" \
  --location "$subscription_id=italynorth" \
  --domain bonus \
  --owner devex
```

`--name ced-prod` creates files in `infra/bootstrapper/ced-prod` and
`infra/core/ced-prod`. `--prefix ced` controls Azure resource naming. The
lifecycle suffix maps `dev`, `uat`, and `prod` to `d`, `u`, and `p`, respectively,
so this example uses `ced-p-...` for Azure resource names. Run the command once
per tenant and environment pair, changing both `--name` and `--prefix` when the
tenant changes.

### How do I choose the output format?

Use `--output json` for structured output. In CI (`CI=1`), the CLI selects JSON
output automatically.

### How do I enable verbose output or check the version?

Pass `--verbose` (or `-v`) for debug logging. Pass `--version` (or `-V`) to print
the CLI version.
