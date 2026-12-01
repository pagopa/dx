---
name: dx-cli-companion
description: "Guide the use of the DX CLI for bootstrap tasks. Use when the user wants to inspect the CLI contract with `spec`, create a repository with `init`, create an environment with `add environment`, or scaffold multi-tenant environments such as `ced-prod`/`cgn-dev` with custom prefixes. Default to the published npm package `@pagopa/dx-cli`, show the exact parameters before execution, ask for missing inputs upfront, and avoid separate prerequisite checks unless the user explicitly asks to run the local compiled JS entrypoint."
---

# DX CLI Companion

Use this skill when the user wants guided execution of the DX CLI, especially for `init` and `add environment`.

## When to Use This Skill

- Guide a user through DX CLI usage.
- Inspect the command contract with `spec`.
- Initialize a new repository with `init`.
- Add a deployment environment with `add environment`.
- Add a tenant-qualified environment such as `ced-prod` or `cgn-dev` with a tenant-specific prefix.
- Turn an interactive DX CLI flow into a non-interactive command sequence.

## Default Workflow

1. Start by running the CLI spec with the correct launcher. Use the published npm package by default:

   ```bash
   CI=1 npx -y @pagopa/dx-cli spec
   ```

   If the user explicitly asks for the local compiled JS entrypoint, replace that command with `CI=1 node apps/cli/bin/index.js spec`.

2. Read the `init` or `add environment` section from the current spec output and treat it as the source of truth for flags, prompts, and accepted choices.

3. Ask the user upfront for every missing value needed to finish the command without interactive discovery.

4. If `add environment` is missing a subscription ID, you may try to read the current Azure subscription from Azure CLI, show the user both the subscription ID and subscription name, and ask the user to confirm them. If that lookup fails, keep going and let the DX CLI surface the runtime issue.

5. Before execution, show the user the exact parameter set that will be used for the command.

6. Execute the target command directly with `CI=1`.

7. Rely on the DX CLI to report missing auth, toolchain, or environment issues. Do not do separate preflight commands such as `gh auth status`, `terraform -version`, `corepack -v`, or `az login`.

8. If the CLI still stops on a prompt, treat that as a missing input contract: ask the user for the missing value and rerun.

## Command Location

- Run `init` from the directory where the new repository should be created.
- Run `add environment` from inside the generated repository so the CLI can detect the target GitHub repository from the current working tree.
- If the user explicitly wants the local JS entrypoint, run it from the DX repository root or use an absolute path to `apps/cli/bin/index.js`.

## Node Runtime Consistency

- Ensure the Node.js version specified in the .node-version file is installed.
- Always use this version when running the DX CLI instead of relying on the system default.

## Preparing `init`

- Use the current `spec` output as the source of truth for the `init` command contract.
- Collect every missing value before running the command. In practice, expect to ask for the GitHub owner, repository name, description choice, and publish choice.
- Before execution, show a short preview with the exact resolved values for owner, repository name, description, and whether the repository will be published immediately.

### `init` Command Templates

Use `--publish` when the user wants immediate GitHub publication. That avoids the publish confirmation prompt.

Non-empty description, publish now:

```bash
CI=1 npx -y @pagopa/dx-cli init \
  --owner <owner> \
  --name <repo-name> \
  --description "<description>" \
  --publish
```

Intentionally empty description, publish now:

```bash
printf '\n' | CI=1 npx -y @pagopa/dx-cli init \
  --owner <owner> \
  --name <repo-name> \
  --publish
```

Non-empty description, do not publish:

```bash
printf 'n\n' | CI=1 npx -y @pagopa/dx-cli init \
  --owner <owner> \
  --name <repo-name> \
  --description "<description>"
```

Intentionally empty description, do not publish:

```bash
printf '\nn\n' | CI=1 npx -y @pagopa/dx-cli init \
  --owner <owner> \
  --name <repo-name>
```

### `init` Notes

- Run `spec` first even if the command shape seems obvious.
- `--description ""` does not suppress the description prompt; treat an empty description as a deliberate blank-line answer on stdin.
- There is no `--no-publish` flag. If the user does not want publication, answer the publish prompt explicitly on stdin instead of guessing.
- Do not try to configure deployment environments, tenants, prefixes, Azure subscriptions, or `infra/bootstrapper/<env>` folders with `init`. Use `add environment` for those concerns.
- If the user explicitly wants the local JS entrypoint, replace `npx -y @pagopa/dx-cli` with `node apps/cli/bin/index.js`.

## Preparing `add environment`

- Use the current `spec` output as the source of truth for the `add environment` command contract.
- Collect every value needed to avoid follow-up prompts. In practice, expect to ask for the environment name, subscription or account IDs, location mappings, prefix, domain, business unit, management team, auto-confirm choice, and all four Runner App credentials for every new environment.
- Before execution, show a short preview with the exact resolved values for the current run, including subscription and location pairs plus the Runner App values.
- Ask for the four Runner App values (`runner-app-id`, `client-id`, `installation-id`, `private-key-path`) before every `add environment` execution. Existing Azure bootstrap resources do not remove this requirement: the numeric app ID is stored in Azure Key Vault, while the client ID, installation ID, and private key are stored as GitHub environment secrets.
- For multi-tenant architectures, collect both the tenant-qualified environment name and the prefix. The environment name identifies the generated GitHub environment and infrastructure folder (for example `ced-prod` creates `infra/bootstrapper/ced-prod` and `infra/core/ced-prod`), while the prefix identifies the Azure resource naming prefix (for example `ced`). These are separate values and are not passed as `name=prefix`.

### Multi-Tenant Environment Names

Use tenant-qualified environment names when a repository hosts multiple tenants or product scopes that share the same base lifecycle environment.

| Input      | Meaning                                                                                                                    | Example    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `--name`   | Environment identifier. It can be `dev`, `uat`, `prod`, or a tenant-qualified name ending with `-dev`, `-uat`, or `-prod`. | `ced-prod` |
| `--prefix` | Short 2–4 character tenant/product prefix used in Azure resource names.                                                    | `ced`      |

The suffix of `--name` determines the base environment short code used in Azure names: `*-dev` maps to `d`, `*-uat` maps to `u`, and `*-prod` maps to `p`. For example, `--name ced-prod --prefix ced` uses `p` as the environment short code and generates infrastructure under `infra/bootstrapper/ced-prod` and `infra/core/ced-prod`.

### GitHub Runner App Value Sources

When the user needs help locating the Runner App values, point them to <https://dx.pagopa.it/docs/monorepository-setup#setting-up-a-github-app> and map each flag to the GitHub UI explicitly:

- `--runner-app-id`: GitHub App settings page -> **About** or **App details** -> **App ID**
- `--client-id`: same GitHub App settings page -> **About** or **App details** -> **Client ID**
- `--installation-id`: GitHub App settings page -> **Install App** -> open the installation; the numeric ID is in the URL (`.../installations/<id>`)
- `--private-key-path`: GitHub App settings page -> **Private keys** -> **Generate a private key**; save the downloaded `.pem` file locally and pass its path, not the pasted file content

Only GitHub App administrators can retrieve these values from the app settings. If the user cannot access them, tell the user to ask the product's GitHub App managers.

### Missing Subscription ID Flow

If the user did not provide a subscription ID:

1. Try to read it from the current Azure CLI session:

   ```bash
   az account show --query '{id:id,name:name}' -o json
   ```

2. If that command returns a value, show the user both the subscription ID and subscription name, then ask whether that subscription should be used.

3. If Azure CLI is not logged in, not configured, or the command returns no value, do not stop to troubleshoot the session. Continue with the DX CLI workflow and let the CLI report the runtime issue or prompt for the missing input.

This is the only allowed proactive Azure CLI lookup in this skill. Do not expand it into general prerequisite checks.

### `add environment` Command Template

Run this command from inside the generated repository:

```bash
cd /path/to/generated-repo
CI=1 npx -y @pagopa/dx-cli add environment \
  --account <subscription-id> \
  --name <dev|uat|prod|tenant-dev|tenant-uat|tenant-prod> \
  --prefix <prefix> \
  --domain <domain> \
  --location <subscription-id>=<region> \
  --business-unit <business-unit> \
  --management-team <management-team> \
  --runner-app-id <runner-app-id> \
  --client-id <client-id> \
  --installation-id <installation-id> \
  --private-key-path <private-key-path> \
  -y
```

### `add environment` Notes

- `spec` is the first source of truth for the command name, flags, and choices.
- In practice, missing `--business-unit` or `--management-team` causes the command to stop for input, so collect them before execution.
- The runtime requires Runner App credentials whenever it configures a new GitHub environment, regardless of whether the Azure account is already initialized. In `CI=1` mode, missing values produce an explicit error instead of being silently skipped.
- The CLI stores the numeric Runner App ID in Azure Key Vault. It upserts `GH_APP_CLIENT_ID`, `GH_APP_INSTALLATION_ID`, and `GH_APP_KEY` in both the bootstrapper CI and CD GitHub environments; those values are encrypted by the GitHub API and are not rendered into generated Terraform or workflow files.
- Do not defer Runner App value collection to runtime prompts for non-interactive execution: collect all four flags before running the command. Interactive execution prompts for any missing fields.
- Repeat `--account` and `--location` for multi-subscription environments.
- For multi-tenant environments, repeat the command once per tenant/environment combination, using a different `--name` and `--prefix` when needed. Do not encode both values into one flag.
- If the user wants to minimize resource creation while trying a new tenant-qualified name, run without `-y` first so the DX CLI shows the resources to be created and lets the user decline the initialization confirmation. There is no scaffold-only mode for `add environment`: generating bootstrapper/core files for an uninitialized environment also involves repository environment synchronization and, when confirmed, cloud initialization.
- If a subscription was inferred from Azure CLI, show both its ID and name to the user and ask for confirmation before using it.
- The current CLI spec does not expose a separate cost center flag. If the user provides a cost center requirement, surface that mismatch and ask how it should be mapped instead of inventing an unsupported flag.
- If the user explicitly wants the local JS entrypoint, replace `npx -y @pagopa/dx-cli` with `node /absolute/path/to/apps/cli/bin/index.js`.

## Troubleshooting

| Symptom                                              | Meaning                                                         | Action                                                                                        |
| ---------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `? Description` appears during `init`                | The description was not prefilled, or it is intentionally empty | Ask for the description choice upfront; for an empty description, pipe a blank line on stdin. |
| Publish confirmation appears during `init`           | The publish choice was not encoded in the command               | Ask whether to publish now; use `--publish` for yes, or answer `n` on stdin for no.           |
| `? Business unit` appears during `add environment`   | `--business-unit` is missing                                    | Ask for the value and rerun with the flag.                                                    |
| `? Management team` appears during `add environment` | `--management-team` is missing                                  | Ask for the value and rerun with the flag.                                                    |
| Runner App credential prompts appear                 | One or more values are missing for the new GitHub environment   | Ask for the four Runner App values and rerun with the related flags.                          |

## Practical Rules

- Default to the published npm package `@pagopa/dx-cli`.
- Only use the local compiled JS entrypoint when the user explicitly asks for it.
- Always run `spec` first with the chosen launcher.
- Always treat the current `spec` output as the source of truth for flags, prompts, and accepted choices.
- Always gather missing command inputs before the mutating command.
- Always show the final parameter set before running the command.
- Always execute the CLI directly; do not front-load separate prerequisite probes.
- If the subscription ID is missing, optionally try `az account show --query '{id:id,name:name}' -o json`, confirm both values with the user, and otherwise continue without turning that lookup into a prerequisite gate.
- For every `add environment`, always ask runner-app-id/client-id/installation-id/private-key-path before execution.
- In generated repositories, run mutating DX CLI commands with `NODENV_VERSION=$(cat .node-version)` (and install the pinned version if missing) to prevent runtime feature mismatches.
- Stop on unexpected prompts and convert them into explicit user questions for the next run.
