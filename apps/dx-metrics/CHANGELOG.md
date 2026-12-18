## 0.5.36 (2026-12-18)

### 🩹 Fixes

- Bump dependencies ([#2656](https://github.com/pagopa/dx/pull/2656))

## 0.5.35 (2026-12-15)

### 🩹 Fixes

- Bump dependencies ([#2641](https://github.com/pagopa/dx/pull/2641))

## 0.5.34 (2026-12-09)

### 🩹 Fixes

- Bump dependencies ([#2628](https://github.com/pagopa/dx/pull/2628))

## 0.5.33 (2026-12-01)

### 🩹 Fixes

- Bump dependencies ([#2609](https://github.com/pagopa/dx/pull/2609))

## 0.5.32 (2026-11-20)

### 🩹 Fixes

- `buildPullRequestsInsights` now reads the peer benchmark from `input.peerBenchmark` instead of a third positional argument, which brings the call below the parameter limit oxlint enforces. The dashboard passes the benchmark inside the input object and keeps producing the peer-comparison insight. ([#2561](https://github.com/pagopa/dx/pull/2561))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.31 (2026-11-18)

### 🩹 Fixes

- Bump dependencies ([#2512](https://github.com/pagopa/dx/pull/2512))

### ❤️ Thank You

- Danilo Spinelli

## 0.5.30 (2026-11-17)

### 🩹 Fixes

- Bump dependencies ([#2533](https://github.com/pagopa/dx/pull/2533))

## 0.5.29 (2026-11-06)

### 🩹 Fixes

- Update Docker base images to Node.js 24 ([#2504](https://github.com/pagopa/dx/pull/2504))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.28 (2026-11-03)

### 🚀 Features

- Scope dashboard data to signed magic links ([#2466](https://github.com/pagopa/dx/pull/2466))

  The portal no longer serves every repository to every visitor. A visitor's scope
  comes from the magic link they open, and every dashboard endpoint filters its
  data to that scope. The full portfolio is a scope of its own, carried by its own
  link.

  Repositories are grouped by static tags in the shared configuration, so the link
  carries tags rather than a frozen repository list and keeps working when a
  repository is added to a tag.

  - Mint links with `pnpm --filter dx-metrics scope:link`.
  - Dashboard responses are now `private, no-store`: the payload depends on the
    caller's cookie, so no shared cache may store it.
  - Deployments need `DX_METRICS_SCOPE_SECRET` before the portal serves any data:
    without it, no link can be verified.

  Breaking: `DxMetricsConfig.repositories` is now a list of objects with `name` and
  `tags`, not a list of strings. Consumers that only need the names can use
  `defaultImportFileConfig.repositories`.

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.14

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.27 (2026-11-02)

### 🩹 Fixes

- Move nx.release metadata to package.json ([#2461](https://github.com/pagopa/dx/pull/2461))

### ❤️ Thank You

- Luca Cavallaro

## 0.5.26 (2026-11-02)

### 🚀 Features

- Add custom date ranges, per-pipeline trend charts and per-module Terraform usage to DX Metrics ([#2457](https://github.com/pagopa/dx/pull/2457))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.13

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.25 (2026-10-08)

### 🩹 Fixes

- Update dependencies ([#2319](https://github.com/pagopa/dx/pull/2319))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.12

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.24 (2026-10-01)

### 🩹 Fixes

- Update YAML, Next.js, and Axios dependencies ([#2288](https://github.com/pagopa/dx/pull/2288))

### ❤️ Thank You

- Danilo Spinelli

## 0.5.23 (2026-09-25)

### 🚀 Features

- Add a Copilot dashboard to the DX Metrics portal. It reports Copilot code review adoption and how it pairs with human review, the Copilot review rate by pull-request size, pull requests opened by the Copilot coding agent, and Copilot co-authored commits, with deterministic insights and a reusable dual-axis bar-and-line chart. ([#2272](https://github.com/pagopa/dx/pull/2272))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.22 (2026-09-24)

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.11

## 0.5.21 (2026-09-24)

### 🚀 Features

- Add multi-repository selection to the metrics dashboards ([#2262](https://github.com/pagopa/dx/pull/2262))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.10

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.20 (2026-09-23)

### 🩹 Fixes

- Fix the Workflows dashboard failing to load after the DX pipeline classification change ([#2258](https://github.com/pagopa/dx/pull/2258))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.19 (2026-09-23)

### 🩹 Fixes

- Fix the DX Team bus-factor insight to count only commits on non-DX repositories ([#2247](https://github.com/pagopa/dx/pull/2247))
- Classify the DX repository's own workflows as DX pipelines in the Workflows dashboard ([#2252](https://github.com/pagopa/dx/pull/2252))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.18 (2026-09-23)

### 🚀 Features

- Add a dark/light theme toggle and light mode to the metrics dashboards ([#2245](https://github.com/pagopa/dx/pull/2245))

### ❤️ Thank You

- Copilot Autofix powered by AI @github-advanced-security[bot]
- Danilo Spinelli @gunzip

## 0.5.17 (2026-09-22)

### 🩹 Fixes

- Add preceding-window deltas to every summary card, a stale open-PR backlog reading with links to the pull requests, merge-ownership charts, and grouped sidebar navigation. ([#2230](https://github.com/pagopa/dx/pull/2230))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.9

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.16 (2026-09-16)

### 🚀 Features

- Rework DX Metrics for trustworthiness and readability: ([#2205](https://github.com/pagopa/dx/pull/2205))

  - `dx-metrics`: deterministic insights (sample size, confidence, severity) on every dashboard, aggregated into a single Executive Summary landing page served by one server-side endpoint; a cross-repository Benchmark dashboard; human-only review timing and equal-window lead-time comparison; ranked bar charts with units, locale-aware dates, data freshness, and loading skeletons.
  - `dx-metrics-import`: capture an append-only techradar adoption snapshot after each import run.
  - `@pagopa/dx-metrics-core`: add the `tech_radar_snapshots` table and new indexes on pull requests, workflow runs, commits, and reviews. Apply with `drizzle-kit push`.

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.8

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.15 (2026-09-09)

### 🩹 Fixes

- Update `next` from 16.3.2 to 16.3.4 (`^16.3.3`) to pick up the security fixes ([#2177](https://github.com/pagopa/dx/pull/2177))
  released in 16.3.3 (GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4), together with the
  patched transitive deps it brings (`sharp` 0.35.4, `nanoid` 3.3.18, `js-yaml`
  3.15.2).

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.14 (2026-09-01)

### 🩹 Fixes

- Upgrade dependencies ([#2080](https://github.com/pagopa/dx/pull/2080))
- Upgrade TypeScript dependencies. ([#2080](https://github.com/pagopa/dx/pull/2080))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.7

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.13 (2026-07-28)

### 🩹 Fixes

- Upgrade dependencies ([#2015](https://github.com/pagopa/dx/pull/2015))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.6

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.11 (2026-07-02)

### 🩹 Fixes

- Upgrade JavaScript dependencies (minor and patch updates) ([#1917](https://github.com/pagopa/dx/pull/1917))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.4

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.10 (2026-06-25)

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.3

## 0.5.9 (2026-06-18)

### 🩹 Fixes

- Stabilize the DX Metrics Docker build by pinning the repository package manager and avoiding Nx workspace resolution inside the image build. ([#1841](https://github.com/pagopa/dx/pull/1841))
- Keep the DX Metrics Docker builds on each package's existing build script so the image build does not re-enter pnpm workspace resolution inside a reduced Docker workspace. ([#1852](https://github.com/pagopa/dx/pull/1852))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.8 (2026-06-09)

### 🩹 Fixes

- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))
- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.2

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.7 (2026-05-19)

### 🩹 Fixes

- Split the DX Metrics portal from the importer ([#1750](https://github.com/pagopa/dx/pull/1750))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-metrics-core to 0.1.1

### ❤️ Thank You

- Copilot @Copilot
- Copilot Autofix powered by AI @Copilot
- Danilo Spinelli @gunzip

## 0.5.6 (2026-05-13)

### 🩹 Fixes

- Add GitHub App support to run Terrawiz import without a separate GITHUB_TOKEN ([#1732](https://github.com/pagopa/dx/pull/1732))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.5 (2026-05-12)

### 🩹 Fixes

- Add missing repositories ([#1734](https://github.com/pagopa/dx/pull/1734))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.4 (2026-05-11)

### 🩹 Fixes

- Address typecheck errors across various files by updating imports and enhancing type definitions. Ensure proper handling of SQL execution and checkpoint management with improved type safety. ([#1729](https://github.com/pagopa/dx/pull/1729))

### ❤️ Thank You

- Christian Calabrese
- Danilo Spinelli

## 0.5.3 (2026-05-08)

### 🩹 Fixes

- Fix dx-metrics checkpoints to match exact since dates and expire after 23 hours. ([#1727](https://github.com/pagopa/dx/pull/1727))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.2 (2026-05-05)

### 🩹 Fixes

- Upgrade some dependencies ([#1690](https://github.com/pagopa/dx/pull/1690))

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.1 (2026-04-17)

### 🩹 Fixes

- Upgrade dependencies ([#1639](https://github.com/pagopa/dx/pull/1639))

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.0

### Minor Changes

- a46bb9b: Add container app job to import metrics on a schedule.

### Patch Changes

- f74034d: Reference React version from dedicated catalog

## 0.4.1

### Patch Changes

- 66b392d: Update to support the newest version of @pagopa/eslint-config (eslint10, new rules)

## 0.4.0

### Minor Changes

- ec25dab: Update `dx-metrics` import authentication to prefer GitHub App installation
  credentials while keeping `GITHUB_TOKEN` as a fallback.

  Migration notes:
  - `apps/dx-metrics/scripts/import.ts` now prefers `GITHUB_APP_ID`,
    `GITHUB_APP_INSTALLATION_ID`, and `GITHUB_APP_PRIVATE_KEY`
  - if GitHub App credentials are not configured, `GITHUB_TOKEN` is still
    accepted as a fallback
  - `GITHUB_APP_PRIVATE_KEY` may be provided either as PEM multiline content or
    with escaped `\n` line breaks

## 0.3.0

### Minor Changes

- 94d5d8c: The /api/health route has been added to check for app's liveness and db connectivity

## 0.2.0

### Minor Changes

- b59bd13: Remove GitHub authentication from `dx-metrics` and make the dashboards
  anonymously accessible.

  The Better Auth runtime and the legacy `user`, `session`, `account`, and
  `verification` tables are no longer part of the app. If you are upgrading an
  existing database, drop those tables before applying the updated Drizzle schema.

## 0.1.1

### Patch Changes

- b2da45c: Implement Dockerfile

## 0.1.0

### Minor Changes

- 93860df: Add Engineering Metric and DX Dashboard
