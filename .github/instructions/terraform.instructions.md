---
description: This file describes the Terraform code style for the project.
applyTo: "**/*.tf, **/*.tfvars, **/project.json, nx.json, .github/workflows/**/*.yaml, .github/workflows/**/*.yml, apps/website/docs/terraform/**/*.md, apps/website/docs/terraform/**/*.mdx, apps/website/docs/monorepository-setup.mdx, plugins/terraform/**/*.md, packages/nx-terraform-plugin/README.md, infra/modules/**/README.md"
---

# Copilot Guidelines for Terraform Code

## General Rules

- Follow the structure used in the `infra/` directory.
- Respect the `.terraform-version` and `.tflint.hcl` configurations.
- Use the custom `dx` provider (see [providers/azure/](../../providers/azure/) and [providers/aws/](../../providers/aws/)) for enhanced DX features.
- Use DX provider methods to setup subnet CIDRs, resource naming, and other best practices.
- Organize infrastructure by environment and region in `infra/resources/<env>/<region>/`.
- Minimize parameter (argument) count with sensible defaults to maximize usability and reduce cognitive load for end users.
- Protect sensitive data using proper mechanisms (e.g., `sensitive = true`, secrets management).
- If you have a resource ID, compute related information internally rather than requiring separate inputs.

## Modules

- Every Terraform module MUST include a `README.md`, `examples/`, and a `tests/` directory.
- Follow the structure and conventions found in `infra/modules/`.
- Store Terraform module publishing metadata (`description`, `provider`, and
  `version`) in the module's `project.json` under `metadata`. Use
  `pnpm nx release plan` for user-facing changes.

## Module Authoring and Infra Changes

- **Expand short-code aliases for provider inputs**: When validation accepts short region codes (such as `itn` or `weu`), map them to the provider's canonical location values as well as resource names, and cover accepted aliases in unit tests.
- **Check cloud policy/quota limits**: When adding IAM trust statements or inline policies, test worst-case input lengths against cloud provider size quotas (such as AWS IAM's 2,048-character trust-policy limit).
- **Verify IAM conditions against the real cloud**: Mocked plans compare policy strings only; when adding or changing cloud-evaluated IAM/ABAC conditions, add an integration or E2E test following [.github/skills/terraform-tests/SKILL.md](../../.github/skills/terraform-tests/SKILL.md).
- **Verify secrets, plugin defaults, and surrounding docs before changing shared infra**: Before deleting shared resources (such as DNS zones), importing secrets, or changing IAM prefixes, find the consumers as `AGENTS.md` requires and verify whether secrets already exist in the target GitHub Environment, and check the default formats emitted by companion plugins (such as [packages/nx-dx-docker-plugin](../../packages/nx-dx-docker-plugin/)). Keep the module's `README.md` consistent across surrounding paragraphs (including which identities or secrets are provisioned automatically).
- **Plan against deployed state**: For each changed default, computed value, or lockfile, check what the next plan does for a consumer already deployed, not only for a fresh apply. Defaults derived from other inputs stay stable (the default port stays 80 when a consumer sets an explicit `image`). `tfmodules.lock.json` entries only move forward to the version the constraint and the in-repo module allow. Changes the provider cannot apply in place (such as resizing a subnet attached to a Container Apps environment) need a staged rollout written in the PR description.
- **Grant access before the workload that resolves it at creation**: Azure resolves Key Vault references and private registry pulls while it creates the workload, before a system-assigned identity can receive a role. Use a user-assigned identity, grant its role first, and make the workload depend on that grant. When the first deploy runs before any image is pushed, start it from a public placeholder image.
- **Target the identity and authorization mode in use**: Before granting roles or documenting them, read the module's `locals.tf` to find which identity performs the action (system-assigned, user-assigned, or a separate staging-slot identity) and whether the Key Vault uses RBAC or access policies, then grant and document for that one.
- **State the real trust boundary**: A federated credential subject pins repository and GitHub Environment, so every job allowed into that environment can assume the identity; GitHub resolves secrets from environment, then repository, then organization. When adding or widening trust on a privileged role, document who can now assume it, make the widening opt-in, and version it as breaking.

## Application Projects and Migrations

- **Honor `@pagopa/nx-terraform` discovery and locking**: Before generating, organizing, or routing Terraform application projects, read [packages/nx-terraform-plugin/README.md](../../packages/nx-terraform-plugin/README.md) (_Project discovery_ and _Terraform module locking_). Application `init:ci` targets enforce frozen lockfiles (`-lockfile=readonly` and `tfmodules.lock.json`), so setup checklists and migration guides must include running local `pnpm nx run <project>:init` and committing both `.terraform.lock.hcl` and `tfmodules.lock.json`.
- **Preserve Terraform state across directory moves**: Moving a Terraform working directory does not change backend state identity. Migration guides must keep the existing backend and state key, disable any legacy pipeline before the first Nx release, and use `terraform init -migrate-state` only when changing backend or key—never instruct users to delete a live state key.
