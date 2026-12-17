## 0.22.34 (2026-12-17)

### 🩹 Fixes

- Document how to migrate from legacy workflows, the npm/Yarn deprecation, the DX CLI codemods, and the Gen2/Nx workflows. ([#2647](https://github.com/pagopa/dx/pull/2647))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.33 (2026-12-17)

### 🩹 Fixes

- Update the DX CLI requirements page with the new prerequisites ([#2635](https://github.com/pagopa/dx/pull/2635))
- Update the Azure deployment guides for manual environment approvals and document migration away from legacy staging inputs. ([#2651](https://github.com/pagopa/dx/pull/2651))
- Rework the DX CLI reference around init and add environment, with a FAQ for workspace concepts, permissions, and tenant-specific examples. ([#2655](https://github.com/pagopa/dx/pull/2655))

### ❤️ Thank You

- Luca Cavallaro

## 0.22.32 (2026-12-15)

### 🩹 Fixes

- Update supported tooling versions ([#2649](https://github.com/pagopa/dx/pull/2649))

### ❤️ Thank You

- Andrea Grillo

## 0.22.31 (2026-12-04)

### 🩹 Fixes

- Document hardened reusable workflow job permissions and checkout credential handling; forked Static Web App pull requests now build on hosted agents. ([#2602](https://github.com/pagopa/dx/pull/2602))

  Callers must grant the reusable job `contents: read`, `packages: read`, `id-token: write` and `pull-requests: write` as applicable. The DX website caller already grants `packages: read`; external callers must do the same. Workflows are consumed through their existing refs and are not independent Nx release projects.

  Git checkout credentials are no longer persisted for the affected build and static-analysis steps. Any subsequent authenticated Git operation must provide its own token explicitly.

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.22.30 (2026-11-27)

### 🩹 Fixes

- Explain how to add the DX runner and move workflows to it one at a time ([#2572](https://github.com/pagopa/dx/pull/2572))
- Document repository Terraform state migration, recovery safeguards, and CI access requirements ([#2341](https://github.com/pagopa/dx/pull/2341))

### ❤️ Thank You

- Marco Comi @kin0992
- Mario Mupo @mamu0

## 0.22.29 (2026-11-26)

### 🩹 Fixes

- Summarize Terraform state backend conventions and direct users to ([#2519](https://github.com/pagopa/dx/pull/2519))
  `dx add environment` or the `terraform-best-practices` skill for setup guidance.
  Preserve existing backends unless migration is requested.

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.22.28 (2026-11-23)

### 🩹 Fixes

- Document inactive Container App revision recovery and guarded rollback behavior. ([#2538](https://github.com/pagopa/dx/pull/2538))

### ❤️ Thank You

- Andrea Grillo

## 0.22.27 (2026-11-20)

### 🩹 Fixes

- Move ESLint to hold and Oxlint to adopt in the technology radar ([#2563](https://github.com/pagopa/dx/pull/2563))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.26 (2026-11-18)

### 🩹 Fixes

- Adopt Oxfmt as the formatter for JavaScript and TypeScript and move Prettier to hold, with no grace period. The radar entries, the devcontainer guidance and the npm script table now point at Oxfmt. ([#2556](https://github.com/pagopa/dx/pull/2556))
- List AzureRM v5 as supported for compatible DX Terraform module releases. ([#2557](https://github.com/pagopa/dx/pull/2557))

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip

## 0.22.25 (2026-11-17)

### 🚀 Features

- Update docs to reflect the new dx-cli `--code-owner` flag ([#2484](https://github.com/pagopa/dx/pull/2484))

### ❤️ Thank You

- Andrea Grillo

## 0.22.24 (2026-11-17)

### 🩹 Fixes

- Document Azure Cost Management actual costs and the --include-actual-cost option. ([#2544](https://github.com/pagopa/dx/pull/2544))
- Document Runner App credential reuse from the common Key Vault ([#2445](https://github.com/pagopa/dx/pull/2445))
- Add opt-in stale PR preview cleanup to the reusable Azure Static Web App workflow, packaged as a composite action. Existing consumers remain unchanged unless enabled; cleanup requires Azure builds read/delete permissions and previews owned by the calling repository. ([#2527](https://github.com/pagopa/dx/pull/2527))
- Ship a `copilot-setup-steps.yml` workflow in the monorepo scaffold, so the GitHub Copilot coding agent can install the workspace dependencies on a freshly generated repository without manual steps. The workflow installs the mise toolchain, authenticates pnpm to GitHub Packages through the `setup-npm-registry` action and installs the dependencies. ([#2536](https://github.com/pagopa/dx/pull/2536))

  GitHub Packages asks for a token even for the public packages it serves, and the scaffold depends only on public ones, so the workflow authenticates with the repository's own workflow token and needs no secret. That also makes it independent of where Copilot takes its credentials from: the workflow token is available in every run, including the one Copilot executes before the agent starts. The workflow keeps the private case reachable by pointing the `token` input at a secret and granting the repository under `Manage Actions access` in the package settings. The generated `README.md` and `AGENTS.md` document the workflow and the local setup that writes a token to the git-ignored `.npmrc`.

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip
- Mario Mupo @mamu0

## 0.22.23 (2026-11-03)

### 🩹 Fixes

- Replace department CostCenter with DX specific ([#2478](https://github.com/pagopa/dx/pull/2478))

### ❤️ Thank You

- Andrea Grillo

## 0.22.22 (2026-11-03)

### 🩹 Fixes

- Retire the optional version-plan warning workflow ([#2458](https://github.com/pagopa/dx/pull/2458))

  The optional `validate-v1` workflow for pull-request version-plan warnings was
  removed because it was unused.

### ❤️ Thank You

- Christian Calabrese

## 0.22.21 (2026-10-28)

### 🩹 Fixes

- Document the `padef@pagopa-dx` plugin name after the AIEPDF and PAF renames. ([#2425](https://github.com/pagopa/dx/pull/2425))

  ## Migration guide

  The plugin was previously published as `aiepdf@pagopa-dx` and then as
  `paf@pagopa-dx`. Replace the old entry in `enabledPlugins` with
  `padef@pagopa-dx` to keep the plugin enabled.

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.20 (2026-10-23)

### 🩹 Fixes

- Add SaveMoney user guide ([#2393](https://github.com/pagopa/dx/pull/2393))
- Announce that DX tooling drops AzureRM v4 support on 31 December 2026 and document advisory warnings in Terraform plan/apply workflows. ([#2326](https://github.com/pagopa/dx/pull/2326))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 0.22.19 (2026-10-21)

### 🩹 Fixes

- Update the dx init documentation for the validate-v2 alignment: the generated Code Review workflow, GitHub Packages authentication, Trivy configuration and the Nx Terraform plugin check in dx doctor. The GitHub Packages prerequisite now documents the up-front check performed by dx init. ([#2347](https://github.com/pagopa/dx/pull/2347))
- Update references to keep-alive page ([#2373](https://github.com/pagopa/dx/pull/2373))
- Authenticate the reusable workflows to GitHub Packages before installing dependencies. `release-v2`, `release-terraform-v1`, `deploy-v1`, `release-azure-staticapp-v1` and `release-azure-staticassets-v1` now run `setup-npm-registry`, so consumers that reference DX packages through pnpm's `gh:` alias no longer fail with `ERR_PNPM_FETCH_401`. ([#2390](https://github.com/pagopa/dx/pull/2390))

  Because a reusable workflow can only downgrade the permissions granted by its caller, the calling jobs must declare `packages: read` (`packages: write` for releases). The action README and the consumer docs now describe the requirement and explain that Yarn 2+ ignores the exported npmrc.

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip

## 0.22.18 (2026-10-14)

### 🩹 Fixes

- Update the Docker Nx plugin installation documentation ([#2349](https://github.com/pagopa/dx/pull/2349))

### ❤️ Thank You

- Luca Cavallaro

## 0.22.17 (2026-10-12)

### 🚀 Features

- Move Changeset to the Hold ring, add the DX Nx plugins for Docker and Terraform, and document mise for agent sandboxes on the technology radar. ([#2335](https://github.com/pagopa/dx/pull/2335))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.16 (2026-10-09)

### 🩹 Fixes

- Document stable staging URLs for healthy Multiple-mode Container App releases. ([#2281](https://github.com/pagopa/dx/pull/2281))

### ❤️ Thank You

- Andrea Grillo

## 0.22.15 (2026-10-08)

### 🩹 Fixes

- Update dependencies ([#2319](https://github.com/pagopa/dx/pull/2319))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.1

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.14 (2026-10-06)

### 🩹 Fixes

- Update Terraform apply documentation to reference @pagopa/nx-terraform. ([#2301](https://github.com/pagopa/dx/pull/2301))

### ❤️ Thank You

- Luca Cavallaro

## 0.22.13 (2026-10-06)

### 🩹 Fixes

- Make the tests plugin available in the DX marketplace ([#2268](https://github.com/pagopa/dx/pull/2268))

### ❤️ Thank You

- Marco Comi @kin0992

## 0.22.12 (2026-10-06)

### 🩹 Fixes

- Align infra_apply workflow to Nx orchestration ([#2232](https://github.com/pagopa/dx/pull/2232))
- CSP tags documentation has been updated to the agreed tags ([#2282](https://github.com/pagopa/dx/pull/2282))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 0.22.11 (2026-10-01)

### 🩹 Fixes

- Simplify drift detection Slack notifications with environment labels and direct job links, without changing caller configuration. ([#2280](https://github.com/pagopa/dx/pull/2280))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.22.10 (2026-09-24)

### 🩹 Fixes

- Add section for Container App workflow auto approval ([#2201](https://github.com/pagopa/dx/pull/2201))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.22.9 (2026-09-23)

### 🩹 Fixes

- Document mise setup requirements ([#2218](https://github.com/pagopa/dx/pull/2218))

### ❤️ Thank You

- Marco Comi @kin0992

## 0.22.8 (2026-09-22)

### 🚀 Features

- Add XState to the technology radar. ([#2193](https://github.com/pagopa/dx/pull/2193))
- Add @pagopa/eslint-config to the technology radar in the Adopt ring. ([#2226](https://github.com/pagopa/dx/pull/2226))
- Add Drizzle to the technology radar in the Trial ring. ([#2227](https://github.com/pagopa/dx/pull/2227))

### 🩹 Fixes

- Align DX plugins with Agent Plugins 1.0 ([#2207](https://github.com/pagopa/dx/pull/2207))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.0

### ❤️ Thank You

- Danilo Spinelli @gunzip
- LazyAfternoons @LazyAfternoons
- Marco Comi @kin0992

## 0.22.7 (2026-09-16)

### 🚀 Features

- Add Azure App Configuration to technology radar in the Assess ring. ([#2197](https://github.com/pagopa/dx/pull/2197))
- Add mise to technology radar as a polyglot tool version manager in the Adopt ring. ([#2196](https://github.com/pagopa/dx/pull/2196))

### 🩹 Fixes

- Correct Azure Entra group naming in the setup and IAM documentation to use the Technology-owned singular `admin` name without domain-qualified suffixes. ([#2194](https://github.com/pagopa/dx/pull/2194))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip
- Marco Comi @kin0992

## 0.22.6 (2026-09-15)

### 🚀 Features

- Add Expo to the Technology Radar ([#2187](https://github.com/pagopa/dx/pull/2187))

### ❤️ Thank You

- LazyAfternoons @LazyAfternoons

## 0.22.5 (2026-09-11)

### 🚀 Features

- Replace Flipper with Reactotron on technology radar ([#2183](https://github.com/pagopa/dx/pull/2183))
- Add Proxyman to technology radar ([#2184](https://github.com/pagopa/dx/pull/2184))

### ❤️ Thank You

- Copilot App @Copilot
- Danilo Spinelli
- LazyAfternoons @LazyAfternoons

## 0.22.4 (2026-09-10)

### 🩹 Fixes

- Fix the Oxlint and Oxfmt technology radar entry descriptions to reference the Trial ring. ([#2179](https://github.com/pagopa/dx/pull/2179))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.22.3 (2026-09-01)

### 🚀 Features

- Add oxfmt and oxlint to technology radar ([#2106](https://github.com/pagopa/dx/pull/2106))

### 🩹 Fixes

- Upgrade dependencies ([#2080](https://github.com/pagopa/dx/pull/2080))
- Fix link to tooling lifecycle ([#2107](https://github.com/pagopa/dx/pull/2107))
- Mark Terraform 1.14.x as deprecated with EOL on September 30, 2026 ([#2108](https://github.com/pagopa/dx/pull/2108))
- Upgrade TypeScript dependencies. ([#2080](https://github.com/pagopa/dx/pull/2080))
- Drop support for Terraform versions older than 1.14.0. The minimum required Terraform version is now 1.15.0, and it is suggested to use 1.16.0 or later. ([#2086](https://github.com/pagopa/dx/pull/2086))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.3

### ❤️ Thank You

- Andrea Grillo
- Copilot App @Copilot
- Marco Comi @kin0992

## 0.22.2 (2026-07-28)

### 🩹 Fixes

- Upgrade dependencies ([#2015](https://github.com/pagopa/dx/pull/2015))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.2

### ❤️ Thank You

- Marco Comi @kin0992

## 0.22.0 (2026-07-09)

### 🚀 Features

- Add SKILL to generate integration tests. ([#1920](https://github.com/pagopa/dx/pull/1920))

### ❤️ Thank You

- Copilot @Copilot
- Copilot Autofix powered by AI @Copilot
- Danilo Spinelli @gunzip

## 0.21.1 (2026-07-08)

### 🩹 Fixes

- Fix the "Technology Radar" link on the docs homepage, which pointed to the external `pagopa.github.io/technology-radar` site instead of the internal `/radar` page. ([#1955](https://github.com/pagopa/dx/pull/1955))

### ❤️ Thank You

- Andrea Grillo
- Copilot App @Copilot

## 0.21.0 (2026-07-02)

### 🚀 Features

- Update TLS certificate renewal process ([#1870](https://github.com/pagopa/dx/pull/1870))

### 🩹 Fixes

- Upgrade JavaScript dependencies (minor and patch updates) ([#1917](https://github.com/pagopa/dx/pull/1917))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.0

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.20.0 (2026-06-30)

### 🚀 Features

- Add GitHub login as a requirement to use the cli ([#1838](https://github.com/pagopa/dx/pull/1838))

### ❤️ Thank You

- Andrea Grillo

## 0.19.5 (2026-06-25)

### 🩹 Fixes

- Remove "terraform_docs on resources" from pre-commit-config ([#1893](https://github.com/pagopa/dx/pull/1893))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.1.0

### ❤️ Thank You

- Andrea Grillo

## 0.19.4 (2026-06-23)

### 🩹 Fixes

- Upgrade actions/checkout reference in documentation ([#1882](https://github.com/pagopa/dx/pull/1882))

### ❤️ Thank You

- Andrea Grillo

## 0.19.3 (2026-06-18)

### 🩹 Fixes

- Remove the feature of exposing prompts via the DX MCP server in favor of [plugins](https://dx.pagopa.it/docs/coding-with-ai/plugin-marketplace) ([#1863](https://github.com/pagopa/dx/pull/1863))

### ❤️ Thank You

- Christian Calabrese

## 0.19.2 (2026-06-09)

### 🩹 Fixes

- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))
- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))

### 🧱 Updated Dependencies

- Updated @pagopa/dx-mcpprompts to 0.2.9

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.19.1 (2026-06-04)

### 🩹 Fixes

- Update dx CLI doc with Azure Advisor in SaveMoney ([#1784](https://github.com/pagopa/dx/pull/1784))

### ❤️ Thank You

- Danilo Spinelli @gunzip
- Mario Mupo @mamu0

## 0.19.0 (2026-06-03)

### 🚀 Features

- Redesign the docs sidebar navigation ([#1797](https://github.com/pagopa/dx/pull/1797))

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot

## 0.18.2 (2026-05-27)

### 🩹 Fixes

- Update links to docker validation workflow ([#1800](https://github.com/pagopa/dx/pull/1800))

### ❤️ Thank You

- Andrea Grillo

## 0.18.1 (2026-05-25)

### 🩹 Fixes

- Document required GitHub App permissions for self-hosted runners in the monorepo setup guide. ([#1787](https://github.com/pagopa/dx/pull/1787))

### ❤️ Thank You

- Christian Calabrese

## 0.18.0 (2026-05-20)

### 🚀 Features

- Add tooling lifecycle and support page ([#1778](https://github.com/pagopa/dx/pull/1778))

### ❤️ Thank You

- Andrea Grillo

## 0.17.0 (2026-05-07)

### 🚀 Features

- Update Technology Radar to include DX tools ([#1686](https://github.com/pagopa/dx/pull/1686))

### ❤️ Thank You

- Christian Calabrese @christian-calabrese
- Copilot
- Danilo Spinelli @gunzip

## 0.16.2 (2026-05-05)

### 🩹 Fixes

- Upgrade some dependencies ([#1690](https://github.com/pagopa/dx/pull/1690))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.4
- Updated @pagopa/dx-mcpprompts to 0.2.8

### ❤️ Thank You

- Marco Comi @kin0992

## 0.16.1 (2026-04-29)

### 🩹 Fixes

- Update Nx release docs for the PR warning flow
  ([#1651](https://github.com/pagopa/dx/pull/1651))

  The documentation now explains the warning shown on pull requests, what it
  means, and how to resolve it with a version plan.

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.16.0 (2026-04-17)

### 🚀 Features

- Move fp-ts entry in Tech Radar to hold, and add deprecation rationale.
  ([#1590](https://github.com/pagopa/dx/pull/1590))

### 🩹 Fixes

- Improve documentation for upgraded Terraform pipelines.
  ([#1631](https://github.com/pagopa/dx/pull/1631))
- Upgrade dependencies ([#1639](https://github.com/pagopa/dx/pull/1639))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.3
- Updated @pagopa/dx-mcpprompts to 0.2.7

### ❤️ Thank You

- Christian Calabrese @christian-calabrese
- Copilot @Copilot
- Danilo Spinelli @gunzip
- Marco Comi @kin0992

## 0.15.0 (2026-04-03)

### 🚀 Features

- Add website docs for DX Copilot plugins
  ([#1540](https://github.com/pagopa/dx/pull/1540))

### 🩹 Fixes

- Update docs with new nx-release action page
  ([#1486](https://github.com/pagopa/dx/pull/1486),
  [#1510](https://github.com/pagopa/dx/issues/1510))
- Improve documentation for monorepositories and dx-cli init command
  ([#1487](https://github.com/pagopa/dx/pull/1487))
- Align documentation for Nx Release instead of Changeset, add new page for
  Version Plans ([#1570](https://github.com/pagopa/dx/pull/1570))

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot
- Danilo Spinelli @gunzip
- Luca Cavallaro
- Mario Mupo @mamu0

## 0.14.1

### Patch Changes

- f74034d: Upgrade docusaurus plugin

  The
  [newer version of the docusaurus plugin is backward compatible with the previous version](https://github.com/rachfop/docusaurus-plugin-llms/releases/tag/v0.3.0),
  so this change should not cause any issues.

- 0893d68: Fix broken link in blog post
  apps/website/blog/009-function-app-managed-identity.mdx
- f74034d: Reference React version from dedicated catalog
- Updated dependencies [f74034d]
  - @pagopa/dx-mcpprompts@0.2.6

## 0.14.0

### Minor Changes

- 75f940f: Bump website dependencies including React to v19
- 102e8a0: Create page to describe authentication with Managed Identity between
  APIM and Function App

## 0.13.0

### Minor Changes

- 4e4d4b7: Document agent plugins marketplace usage

## 0.12.9

### Patch Changes

- 442a508: Fix link and update module usage examples in iam-cross-subscription
  page

## 0.12.8

### Patch Changes

- d547c62: Update CLI docs with new SaveMoney features

## 0.12.7

### Patch Changes

- e0a3767: Upgrade dependencies
- Updated dependencies [e0a3767]
  - @pagopa/dx-mcpprompts@0.2.4

## 0.12.6

### Patch Changes

- 107a7ef: Fix documentation about terraform local modules location in the
  filesystem

## 0.12.5

### Patch Changes

- 96ea1c0: Document preference about creation of local modules and variables
  usage

## 0.12.4

### Patch Changes

- 7fb5e8b: Fix broken links and adding missing information to drift detection
  workflow
- 907253d: Update the page related to the permissions of the GitHub token used
  by the DX CLI

## 0.12.3

### Patch Changes

- ad9c693: Put the server name and server URL in a code block, using three
  backtick, to enable the copy to clipboard button

## 0.12.2

### Patch Changes

- d7f2fdf: Document DX best practices when writing terraform

## 0.12.1

### Patch Changes

- d83d537: Remove PAT authentication from the MCP server.

## 0.12.0

### Minor Changes

- e59245d: Improve DX CLI documentation, adding a page that describes the GitHub
  Personal Access Token

## 0.11.5

### Patch Changes

- dce58f4: Document MCP Server GH PAT setup in DX website
- b327972: Switch package manager from Yarn to pnpm in documentation.

## 0.11.4

### Patch Changes

- Updated dependencies [9fb9054]
  - @pagopa/dx-mcpprompts@0.2.0

## 0.11.3

### Patch Changes

- 84422c0: Update dependencies

## 0.11.2

### Patch Changes

- af0079a: Fix formatting of the tip blocks that did not render as expected

## 0.11.1

### Patch Changes

- 62b11e5: Add button to install the DX MCP server in VS Code

## 0.11.0

### Minor Changes

- 9e0333e: Add Blog page about new DX tool: SaveMoney

### Patch Changes

- fcaf084: Remove the "Edit this page" link from website's pages

## 0.10.3

### Patch Changes

- 6901bcd: Update Azure Custom Roles page

## 0.10.2

### Patch Changes

- 8739151: Update docs for Azure App Configuration section

## 0.10.1

### Patch Changes

- cfb975f: Update CLI doc with Static Web App check in SaveMoney tool

## 0.10.0

### Minor Changes

- 8d0d661: Documents the init command of the CLI

### Patch Changes

- ccc9ff1: Update savemoney doc
- Updated dependencies [e684e1a]
  - @pagopa/dx-mcpprompts@0.1.0

## 0.9.5

### Patch Changes

- e65b885: Fix the documentation about MCP server setup in VSCode with GitHub
  Copilot

## 0.9.4

### Patch Changes

- 9df8a84: Remove invalid value from allowed Azure Tags
- 70fd2a5: Replace azurerm keyvault's deprecated property
  "enable_rbac_authorization" with "rbac_authorization_enabled"
- Updated dependencies [9db820c]
  - @pagopa/dx-mcpprompts@0.0.3

## 0.9.3

### Patch Changes

- 2c90daa: Fix broken links in Azure docs
- 324e584: Avoid tracking each keystroke while searching the website
- 6f8f23b: Add `onBrokenAnchors` so the website build fails whit any invalid
  link

## 0.9.2

### Patch Changes

- e0a46c7: Add Getting Support page, and minor refinement for deprecated pages

## 0.9.1

### Patch Changes

- ca5c98f: Moved Azure DX Provider docs to Azure section
- 8de28e9: Move CDN docs to static assets (CDN and FrontDoor)
- 15917a5: Document storage account eventgrid trigger

## 0.9.0

### Minor Changes

- 0d8e640: Added examples before / after DX in blog post

## 0.8.5

### Patch Changes

- 1619aef: Update navbar items and enhance blog title styling
- 88596b6: Refactor docs for Azure Static Web Apps

## 0.8.4

### Patch Changes

- 421e8a4: Add @pagopa/eslint-config package documentation

## 0.8.3

### Patch Changes

- 1841454: Include input sku_size in Azure Static Web Apps HCL snippet
- 8ea5b13: Enabled llms.txt generation

## 0.8.2

### Patch Changes

- 707b5cf: Document AWS to Azure VPN module

## 0.8.1

### Patch Changes

- 7af2739: Prefix can now be long up to 4 characters instead of strictly 2
  characters

## 0.8.0

### Minor Changes

- a3f3535: Fix privacy policy

## 0.7.0

### Minor Changes

- 98097db: Change docs info-architecture and styles

## 0.6.0

### Minor Changes

- 2b751a4: Add analytics capabilities and GDPR information

## 0.5.1

### Patch Changes

- 13dd586: Add sbom documentation
- 3b5d55d: Update cdn deploy workflow url

## 0.5.0

### Minor Changes

- 2cc91e0: Update infrastructure folder structure documentation

  Updated the infrastructure folder structure conventions to reflect the current
  best practices:
  - **Replaced `identity` folder with `bootstrapper`**: Due to its broader
    configuration scope (GitHub runner, GitHub environments, GitHub environment
    secrets, and managed identities), the `bootstrapper` name better reflects
    the comprehensive setup it provides. The infrastructure setup now uses a
    `bootstrapper` folder containing environment-specific configurations
    (dev/prod)
  - **Added `core` folder documentation**: Documented the optional `core` folder
    for shared subscription resources like Azure Key Vaults and Log Analytics
    Workspace
  - **Updated folder descriptions**: Clarified the purpose and usage of each
    folder:
    - `repository`: Contains GitHub repository settings using the
      `github-environment-bootstrap` module
    - `bootstrapper`: Contains the `azure-github-environment-bootstrap` module
      for creating GitHub runners, managed identities, and environment
      configurations
    - `core`: Optional folder for shared subscription-level resources
    - `resources`: Application-specific resource definitions

### Patch Changes

- 7e87a58: Add doc page for Static Web App deploy pipeline

## 0.4.1

### Patch Changes

- 4142f1a: Document custom roles

## 0.4.0

### Minor Changes

- 25f7786: Migrate to Node 22

## 0.3.1

### Patch Changes

- ce98aa8: Bump dependencies to fix a peerDependency warning

## 0.3.0

### Minor Changes

- 0919f37: Add `@pagopa/eslint-config` as dependency

  Also, add `lint` and `format` scripts and run them. Remove the
  `babel.config.js` file, as it is not needed anymore.

## 0.2.6

### Patch Changes

- 7684ade: Remove Opex migration guide

## 0.2.5

### Patch Changes

- b83403f: Added blog post about terraform registry adoption
- 1667bf1: Upgrade dependencies

## 0.2.4

### Patch Changes

- 737c0a3: Add static analysis pipeline documentation

## 0.2.3

### Patch Changes

- 1741017: Upgrade docusaurus dependencies

## 0.2.2

### Patch Changes

- 160773a: Add instructions and examples to instrument Next.js app on Azure App
  Service

## 0.2.1

### Patch Changes

- dd1bf6d: Add cdn action documentation
- b065065: Add Legacy workloads documentation on website
- e0ed5af: Add Terraform Provider documentation page

## 0.2.0

### Minor Changes

- 2aa5329: Create code review guidelines
- c92f4c3: Create Git guidelines

### Patch Changes

- 133aa87: Add a note about Tracking System Reference to avoid the use of `#`

## 0.1.1

### Patch Changes

- 193f552: Update PR description guideline discouraging the use of images and
  links in PR description

## 0.1.0

### Minor Changes

- 6f727d4: Create Pull Request guidelines

### Patch Changes

- d68e21d: Edit terraform registry documentation after namespace change to
  pagopa-dx
- 5d51cf0: Make sidebar collapsible to make navigation easier
- 7a1868c: Improve AI documentation clarity and consistency

## 0.0.4

### Patch Changes

- e06c59a: Update article adding information about the instrumentation of ESM
  app

## 0.0.3

### Patch Changes

- 8fd8da4: Publishing terraform registry modules documentation refactored to
  enhance readability

## 0.0.2

### Patch Changes

- e193f54: Added troubleshooting sha256sum error and how to disable automatic
  pre-commits

## 0.0.1

### Patch Changes

- 7cc17f0: Document how to securely use terraform registry modules
- 68532dc: Document how to publish terraform modules to the registry
