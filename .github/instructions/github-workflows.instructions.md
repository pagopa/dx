---
description: Guidelines for writing reusable GitHub Actions workflows and actions.
applyTo: ".github/workflows/**/*.yaml, .github/workflows/**/*.yml, **/action.yaml, **/action.yml, actions/**/*.ts"
---

# Copilot Guidelines for GitHub Workflows and Actions

This document provides guidelines and best practices for creating high-quality, maintainable, and secure reusable GitHub Actions workflows and composite actions within the PagoPA DX repository.

## General Rules

### 1. Configuration: Inputs vs. Environment Variables

Always prefer explicit inputs over implicit environment variables for workflow and action configuration.

- **Explicit is better than Implicit**: Using `on.workflow_call.inputs` or `inputs` in actions defines a clear contract. Callers know exactly what information is required.
- **Predictability**: Environment variables can be accidentally inherited or shadowed. Inputs are scoped and verified by GitHub Actions.
- **Single-run Focus**: Design workflows to be "single-run" where all necessary state is passed in via arguments/inputs, avoiding reliance on pre-existing environment state.
- **Pass only consumed env vars**: Inspect the called action's `action.yaml` before copying boilerplate `env:` blocks or passing environment variables it does not read.

### 2. Version Pinning

Maintain a clear distinction between internal and external dependencies.

- **Internal-only actions/workflows (same repository, never called externally)**: Reference sibling actions and reusable workflows with the self-repository `$/` syntax (e.g. `uses: $/actions/csp-login`, `uses: $/.github/workflows/static_analysis.yaml`), without a `@ref` suffix. `$/` always resolves to the exact commit currently running, so it never needs to track `main` and automatically stays in sync even when the caller is pinned to a tag or full commit SHA.
  - **Important caveat**: `$/` always resolves against the **top-level caller's repository and commit**, even through nested composite actions and reusable workflows. `pagopa/dx` is a shared workflow/action provider consumed directly by many other repositories (e.g. via `uses: pagopa/dx/.github/workflows/infra_apply.yaml@main`). Do **not** use `$/` inside any workflow that declares `on: workflow_call` or any composite action under `actions/` (or one it calls, transitively) that is part of the publicly-versioned, cross-repo-consumable surface — a `$/` reference there would resolve to the _external caller's_ repository and fail. Reserve `$/` for `_`-prefixed orchestrator workflows and other files that are only ever triggered by events in this same repository and can never be a `uses:` target for another repository.
  - For these publicly-consumable workflows and actions, keep using `pagopa/dx/...@main` (acceptable for internal-to-the-org dependencies during development or when part of the same lifecycle as the caller).
- **External Actions**: **MUST** always be pinned to a specific version using a full commit SHA. This protects the pipeline from supply chain attacks and prevents unexpected failures caused by upstream breaking changes.

### 3. Parameter Management

Keep the user interface of your reusable workflows clean and simple.

- **Minimized Count**: Only expose parameters that are strictly necessary.
- **Sensible Defaults**: Provide defaults for optional inputs to simplify the common use cases.
- **Avoid Redundant Inputs**: Do not include inputs that can be inferred from context.

### 4. Logic Isolation

Avoid "YAML hell" by keeping workflow files focused on orchestration rather than implementation.

- **External Scripts**: If a shell script exceeds a few lines or involves complex logic (branching, loops, error handling), isolate it into an external Bash or TypeScript script.
- **Action scripts in TypeScript**: For composite/Node actions with complex logic, write scripts in TypeScript (bundled with the action's bundler, e.g. `tsup` or `tsdown`) and unit-test them directly with Vitest, rather than adding undeclared CLI dependencies such as `jq` or scraping inline bash out of YAML in tests.
- **Reuse plugin metadata**: Consume computed values exposed by Nx plugin targets/metadata instead of duplicating naming logic in workflow scripts.
- **Strict bash blocks**: Start multi-line `run:` bash blocks with `set -euo pipefail`.
- **Dedicated Actions**: For complex logic requiring dependencies or reuse across multiple workflows, create a dedicated composite action with its own `package.json`. This allows for independent testing and versioning.
- **Maintainability**: Smaller YAML files are easier to audit. Complex logic belongs in languages with better tooling for testing and linting (like TypeScript).

### 5. Concurrency and State Management

- **Concurrency Groups**: Use concurrency groups to prevent parallel runs where sequential execution is needed (e.g., deployments).
- **Least-privilege tokens and output timing**: Scope write-capable tokens (such as `GH_TOKEN`) to the exact commands that need them (pass inline or `unset` before build/install steps), and emit completion outputs (such as `published=true`) inside the step that performs the work (plus explicit early-exit paths).
- **Pin mutable tags once before matrices**: In multi-target deployment matrices, resolve mutable image tags (such as `latest`) to an immutable digest once before the matrix job so every target receives the same artifact.

### 6. Environment Gating and Workflow Symmetry

- **Gate on existing paired environments**: When dynamically discovering GitHub Environments for plan or apply jobs, preserve full environment names (including family prefixes such as `infra-` and `opex-`) and schedule a project, or reference either `environment:` name, only when BOTH exact paired environments (`*-ci` for plan and `*-cd` for apply) already exist. Referencing any missing `environment:` name, including a derived `*-ci` from an existing `*-cd`, causes GitHub Actions to auto-create it without protection rules or required reviewers.
- **Keep validation and release symmetric**: `.github/workflows/validate-v2.yaml` and `.github/workflows/release-terraform-v1.yaml` (along with `_release-terraform.yaml`) form a coupled pair for Terraform discovery and routing. When adding a project family, environment prefix (`*-ci` / `*-cd`), or path routing rule in one, update the counterpart workflow and exclude the new family from generic `infra-*` jobs so plans and credentials stay isolated.
- **Mark read-only jobs and separate concerns**: Use `environment: { name: ..., deployment: false }` on read-only/scheduled checks (matching `.github/workflows/infra_drift_detection.yml`), and place unrelated scheduled checks in their own workflow file rather than appending them to an existing cron workflow. Keep explicit jobs over `strategy.matrix` when downstream jobs consume distinct per-leg `outputs.*`.

### 7. Documentation

- **Hidden Requirements**: Clearly document any hidden requirements or dependencies in pipelines.
- **Input Descriptions**: Provide detailed descriptions for each input parameter to clarify their purpose and usage.
