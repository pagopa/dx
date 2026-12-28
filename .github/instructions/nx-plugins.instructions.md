---
description: Guidelines for authoring Nx plugins, sync generators, and executors in this repository.
applyTo: "packages/nx-*/**, **/generators/**, **/executors/**"
---

# Copilot Guidelines for Nx Plugins and Generators

## Sync Generators

- **Use version-independent ownership markers**: Mark every generated file with a signal that survives template updates (a header comment for HCL/YAML, `metadata.generatedBy` for `project.json`). Verify ownership before overwriting or deleting stale files, and fail before writing anything when an unmarked file collides. Compare against the ownership marker rather than exact equality with the current template so future template upgrades and cleanups continue to work.
- **Keep diffs minimal to bound `nx affected`**: Make each generated file a pure function of its own rendered output. Omit whole-config hashes, timestamps, or cross-environment metadata (`nx sync:check` already compares output bytes), so changes in one environment leave untouched environments (such as `prod`) unaffected.
- **Match downstream CI formatting**: Emit files already formatted for downstream CI checks (`terraform fmt -check`, `oxfmt`, `lint`), so format checks and `pnpm nx sync:check` agree without manual post-formatting.
- **Operate through Nx `Tree` and workspace APIs in generators and sync generators**: Read and write files through the Nx `Tree` rather than walking the real filesystem with `node:fs`. Import programmatic APIs from sibling workspace packages instead of spawning CLI subprocesses with temporary directories, keep `nx sync:check` deterministic offline, and validate real domain invariants rather than adding speculative checks on constant-built paths. This requirement does not apply to `createNodes` graph plugins or executors: they receive no Nx `Tree`, so read the real filesystem through Node APIs such as `node:fs/promises` alongside the appropriate Nx plugin (`CreateNodesV2`, `createNodesFromFiles`) or executor (`ExecutorContext`, `PromiseExecutor`) APIs.

## Plugin Architecture

- **Keep each plugin scoped to one domain**: Keep every `packages/nx-*` plugin independent of sibling domain plugins. When two or more plugins share a platform primitive (such as `project.json` `VersionActions`), extract it into a focused, domain-free package or subpath so each consumer installs only its own domain.
- **Model behavioral modes explicitly**: Represent choices such as authentication method, workspace mode, or publish mode with explicit options or discriminated unions, keeping each config field single-purpose. Centralize per-project override loading (`package.json` vs `project.json`) in one typed resolver per plugin with documented precedence.
- **Honor standard Nx Release flags and isolate CI adapters in executors**: Support standard Nx Release flags (including `--dry-run` / `NX_DRY_RUN`) in every custom `nx-release-publish` executor. Isolate CI-specific behavior (`GITHUB_*` env vars, `GITHUB_STEP_SUMMARY`, BuildKit secret mounts) behind explicit executor inputs or adapter seams.

## Cross-Plugin Contracts

- **Check `@pagopa/nx-terraform` before generating or routing Terraform projects**: Read [packages/nx-terraform-plugin/README.md](../../packages/nx-terraform-plugin/README.md) (_Project discovery_ and _Terraform module locking_) whenever a generator creates Terraform roots or `project.json` files. Enforce the full discovery contract: library markers (`modules` and `_modules`, where roots inside them are `library` projects, such as `infra/modules/...`), ignored directories (`tests`, `_tests`, `examples`, `example`, which are never projects), environment inference from the first path segment matching a known environment anywhere in the path (`dev`, `uat`, `prod` plus `additionalEnvironments` from `nx.json`, falling back to `prod` when none matches), and frozen lockfile requirements for `init:ci`.
- **Publish routing and classification in Nx tags and metadata**: Emit explicit `tags` or typed `metadata` whenever workflows need to group, filter, or route projects (by environment family, registry, or capability), making the plugin the single source of truth for CI selectors.
- **Keep plugin targets decoupled from generic CI actions**: Model target metadata and executor options around the plugin's own domain rather than private channels or custom env-var overrides wired to a specific action (such as `actions/nx-release`). When CI mints short-lived credentials outside Nx, prefer standard token env vars (such as `GH_TOKEN`) and invoke the publisher in its own credential-scoped step.

## Verification

- Verify generated outputs end-to-end against downstream contracts (`fmt:ci`, `nx sync:check`), template-upgrade overwrites, unmarked-file collision refusals, stale-output cleanup, and non-default configuration options.
