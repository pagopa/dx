# PagoPA DX - AI Agent Handbook

Guidelines and architectural context for DevEx initiative development.

## Core Rules

- **No Unsolicited PRs**: NEVER commit or open pull requests without explicit user instructions.
- **Version Plans Mandatory**: Every PR with user-facing changes MUST include a version plan: `pnpm nx release plan`.
- **Breaking Changes**: Be extremely cautious with breaking changes for reusable Terraform modules, GitHub workflows, and published packages (including registry or cross-registry dependency changes). Always provide clear migration paths in version plans. When renaming resources or changing interfaces, try to keep backward compatibility.
- **Find Real Consumers First**: Other `pagopa` repositories call these workflows, actions, modules, and packages, often pinned to `@main`, so a merge reaches them at once. Before changing an interface, default, or behavior, list the callers with `gh search code --owner pagopa '<workflow path or package name>'` and name the affected consumers in the PR description.
- **Every Addition Has a Consumer**: Add an option, config field, or output only for a consumer you can name: code in the same PR or a caller found above. When Nx, a Terraform provider, or GitHub already defines the setting (such as Nx `release.docker.registryUrl`), use that one.

## Repository Map

- `apps/` - Applications (CLI, portals, MCP server, dashboards, documentation site).
- `packages/` - Shared libraries, linter configs, and Nx plugins.
- `plugins/` - Agent plugins published to the PagoPA DX marketplace.
- `infra/modules/` - Opinionated, reusable Terraform modules for AWS and Azure.
- `infra/resources/` - Environment-specific infrastructure organized by `<env>/` (alongside `infra/bootstrapper/`, `infra/core/`, `infra/policy/`, `infra/repository/`, and `infra/scripts/`).
- `providers/` - Custom Terraform providers in Go (`azure/`, `aws/`).
- `actions/` - Reusable GitHub Actions (composite and Node.js).
- `containers/` - Custom container images.

To discover projects, targets, or dependencies, do not rely on a static list — use Nx (`pnpm nx show projects`, e.g. `-p "packages/*"`, `-p "apps/*"`, `-p "tag:terraform"`; `pnpm nx show project <name> --json`; or `pnpm nx graph --file=stdout --focus=<project>`). See the `nx-workspace` skill.

## Technical Stack & Workflows

- **Package Manager**: [pnpm](pnpm-workspace.yaml).
  - Internal deps: use `workspace:^`.
  - Common deps: use `catalog:`.
- **Task Runner**: [Nx](nx.json) orchestrates everything.
  - `pnpm nx affected -t build,test,lint,typecheck`: Local verification for affected projects.
  - `pnpm nx format:check` / `pnpm nx sync:check`: Formatting and workspace sync checks (run in CI via `validate-v2.yaml`).
  - `pnpm nx test <project>`: Target-specific execution.
- **Tools**:
  - `pnpm dx`: Local CLI access (shorthand for [apps/cli](apps/cli/)).
  - `mcpserver`: MCP server for querying DX documentation ([apps/mcpserver](apps/mcpserver/)).

## References

- [DX Documentation site](https://dx.pagopa.it/docs/)
- [Local Instructions](.github/instructions/): TypeScript, TypeScript tests, Nx Plugins, Terraform, GitHub Workflows, Version Plans, Documentation, and Agent Skills guidelines.
- [GitHub Conventions skill](plugins/project-management/skills/github-conventions/SKILL.md): Rules for commit messages, PR titles/descriptions, and branch naming — use this skill whenever committing or opening a pull request.
- **Package contributor notes**: packages with internal procedures keep them in a `CONTRIBUTING.md` next to their code (e.g. [packages/azure-tracing/CONTRIBUTING.md](packages/azure-tracing/CONTRIBUTING.md), [packages/oxlint-config/CONTRIBUTING.md](packages/oxlint-config/CONTRIBUTING.md)). Read it before changing that package; keep it out of the consumer-facing `README.md`.

## Agent skills

### Issue tracker

Issues and specs live in Jira, project `CES`, accessed through the Atlassian MCP server. See [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

Five canonical triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) applied as Jira labels. See [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Multi-context: per-context `GLOSSARY.md` and `docs/adr/` files (e.g. [apps/dx-metrics/GLOSSARY.md](apps/dx-metrics/GLOSSARY.md)); `GLOSSARY-MAP.md` at the root is created lazily when multiple glossaries exist. See [docs/agents/domain.md](docs/agents/domain.md).

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

## General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->
