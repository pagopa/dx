## 5.2.0 (2026-12-11)

### 🚀 Features

- Scope the runner's `Key Vault Secrets User` role to the GitHub credential secrets instead of the whole Key Vault when `use_rbac = true` ([#2634](https://github.com/pagopa/dx/pull/2634))

  The runner identity can no longer read other secrets in the vault. Grant any additional secret explicitly if a workload relied on that access.

### ❤️ Thank You

- Mario Mupo @mamu0

## 5.1.0 (2026-11-25)

### 🚀 Features

- Add support for runners that use only their configured labels ([#2574](https://github.com/pagopa/dx/pull/2574))

### ❤️ Thank You

- Mario Mupo @mamu0

# 5.0.0 (2026-11-17)

### ⚠️  Breaking Changes

- Require the GitHub App Client ID secret in runner jobs. ([#2446](https://github.com/pagopa/dx/pull/2446))

  ## Migration guide

  Before upgrading, add the secret `github-runner-app-client-id` to the Key Vault `common` of your subscriptions with the Client ID of the same GitHub App.

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 4.0.1 (2026-11-03)

### 🩹 Fixes

- Replace department CostCenter with DX specific ([#2478](https://github.com/pagopa/dx/pull/2478))

### ❤️ Thank You

- Andrea Grillo

# 4.0.0 (2026-10-29)

### ⚠️  Breaking Changes

- Allow AzureRM v5 alongside v4 and require Terraform >= 1.16.0. The Terraform floor is a major breaking change for the 18 modules marked major here. The VPN and Cosmos Account modules receive their major upgrade through CES-2366; their minor entries here cover dual-provider support and are superseded by that major bump. ([#2339](https://github.com/pagopa/dx/pull/2339))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 3.0.4 (2026-10-15)

### 🩹 Fixes

- Restore the canonical DX ModuleName tag using the name in project.json, shared with Nx, instead of deriving it from the Terraform installation directory. ([#2364](https://github.com/pagopa/dx/pull/2364))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 3.0.3 (2026-09-16)

### 🩹 Fixes

- Update example Terraform state backends from the DEV environment to UAT. ([#2204](https://github.com/pagopa/dx/pull/2204))

### ❤️ Thank You

- Andrea Grillo
- Copilot App @Copilot

## 3.0.2 (2026-09-15)

### 🩹 Fixes

- Update examples to target UAT environment ([#2192](https://github.com/pagopa/dx/pull/2192))

### ❤️ Thank You

- Andrea Grillo

## 3.0.1 (2026-09-08)

### 🩹 Fixes

- Change Tests environment to UAT ([#2123](https://github.com/pagopa/dx/pull/2123))

### ❤️ Thank You

- Krusty93
- Mario Mupo @mamu0

# 3.0.0 (2026-09-01)

### ⚠️  Breaking Changes

- Drop support for Terraform versions older than 1.14.0. The minimum required Terraform version is now 1.15.0, and it is suggested to use 1.16.0 or later. ([#2086](https://github.com/pagopa/dx/pull/2086))

### ❤️ Thank You

- Andrea Grillo

## 2.0.1 (2026-08-26)

### 🩹 Fixes

- Read module tags from module manifests ([#2053](https://github.com/pagopa/dx/pull/2053))

### ❤️ Thank You

- Christian Calabrese

# 2.0.0 (2026-07-06)

### ⚠️  Breaking Changes

- Set Terraform minimum version to 1.14.0 ([#1940](https://github.com/pagopa/dx/pull/1940))

### ❤️ Thank You

- Andrea Grillo

## 1.3.4 (2026-06-30)

### 🩹 Fixes

- Update Go module dependencies used by Terraform module tests. ([#1916](https://github.com/pagopa/dx/pull/1916))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 1.3.3 (2026-05-07)

### 🩹 Fixes

- Upgrade dependencies ([#1699](https://github.com/pagopa/dx/pull/1699))

### ❤️ Thank You

- Danilo Spinelli @gunzip
- Marco Comi @kin0992

## 1.3.2 (2026-05-05)

### 🩹 Fixes

- Adds a module diagram and new E2E tests with examples. ([#1670](https://github.com/pagopa/dx/pull/1670))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 1.3.1

### Patch Changes

- c2e4a35: Update documentation to reflect recent changes to replace GitHub PATs with Apps

## 1.3.0

### Minor Changes

- 92e5cc3: Switch to GitHub App-based authentication replacing PAT-based. This approach is generally more secure and scalable.

## 1.2.1

### Patch Changes

- 8f7ca94: Align examples

## 1.2.0

### Minor Changes

- dc2120f: Enable enableEtags property on the KEDA scale rule to mitigate rate limit issue with GitHub

## 1.1.3

### Patch Changes

- 1ac674f: Fix an issue where which prevented the creation of the Container App Job with long repository names and prefix with more than 2 characters

## 1.1.2

### Patch Changes

- 808481e: Update default values for container vCPU and Memory

## 1.1.1

### Patch Changes

- 6f94721: Fix GITHUB_PAT secret and added container_app_environment.secrets optional value

## 1.1.0

### Minor Changes

- f5564d9: Updated module to add container_app_environment.image optional value

## 1.0.10

### Patch Changes

- 58f75f6: Remove key vault data source

## 1.0.9

### Patch Changes

- e73a238: Add module version tag

## 1.0.8

### Patch Changes

- 4fb5b12: Improve the descriptions of variables and outputs. Add missing descriptions where not provided.

## 1.0.7

### Patch Changes

- f37f3f0: Improved code syntax
- 350d4f6: This patch ensures that repository names longer than 16 characters have trailing hyphens (`-`) removed as considered invalid by the CSP.

## 1.0.6

### Patch Changes

- ac04089: Add module description and main features

## 1.0.5

### Patch Changes

- d112b74: Replace naming convention module with DX provider functions

## 1.0.4

### Patch Changes

- 7d552d4: Update reference to Azure Naming Convention Module

## 1.0.3

### Patch Changes

- 8dda982: Add a description in the package.json file

## 1.0.2

### Patch Changes

- 1d56ff3: Relative module referencing substituted with terraform registry referencing

## 1.0.1

### Patch Changes

- 8582e8c: Allow override of gh runner labels to support multi env multi subscription cases

## 0.0.2

### Patch Changes

- 19b6c8a: Allow usage of labels for multi subscription environments
