---
description: Guidelines for writing Nx release version plans and consumer rollout notes.
applyTo: ".nx/version-plans/**/*.md"
---

# Copilot Guidelines for Version Plans

Follow [apps/website/docs/github/pull-requests/version-plan.md](../../apps/website/docs/github/pull-requests/version-plan.md) for single-project versioning and breaking-change `major` bumps (including migration guides).

## Rollout Sequencing

- **Match release timing when workflows and packages ship together**: When a PR updates a reusable workflow (such as `release-v2.yaml` consumed via `@main`) alongside a companion package, state the real upgrade order: external callers tracking `@main` cannot upgrade the package _before_ the workflow changes. Distinguish workspace callers (which build from source) from external callers, and note any prerequisites (such as pre-existing repositories or single-owner limits).
- **Treat registry exclusivity as breaking**: Moving a published package to GitHub Packages only (or changing registries) breaks existing npmjs consumers and requires the `major` bump rules referenced above (see also [TypeScript dependencies and publishing guidelines](./typescript.instructions.md#dependencies-and-publishing)).
