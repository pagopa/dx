## 3.1.1 (2026-12-04)

### 🩹 Fixes

- Add automation CI GitHub environments ([#2612](https://github.com/pagopa/dx/pull/2612))

  ## Migration guide

  The module now creates `automation-<environment>-ci`. Repositories that already
  declare these environments elsewhere in Terraform must hand them over to the
  module, otherwise two resources would manage the same environment.

  Skip this guide if no `automation-<environment>-ci` environment is declared
  outside the module.

  1. Upgrade the module and its lock:

     ```bash
     pnpm nx run repository:init --args=-upgrade
     ```

  2. In the same Terraform root, add one `moved` block per environment and delete
     the old resource declaration:

     ```hcl
     moved {
       from = <OLD_RESOURCE_ADDRESS>
       to   = module.<MODULE_NAME>.github_repository_environment.automation_ci["<ENVIRONMENT>"]
     }
     ```

     If another Terraform root manages the environment, run these in order, each
     in the root indicated, and do not apply the old root before step 2:

     ```bash
     # 1. In the root that uses the module
     terraform import 'module.<MODULE_NAME>.github_repository_environment.automation_ci["<ENVIRONMENT>"]' <REPOSITORY>:automation-<ENVIRONMENT>-ci

     # 2. In the old root
     terraform state rm <OLD_RESOURCE_ADDRESS>
     ```

     Then delete the old resource declaration from the old root.

  3. Run `terraform plan`: it must not create, destroy or replace any
     `automation-<environment>-ci` environment.

### ❤️ Thank You

- Mario Mupo @mamu0

## 3.1.0 (2026-11-25)

### 🚀 Features

- The module can now create private repositories through the new `visibility` variable (default: `public`) ([#2589](https://github.com/pagopa/dx/pull/2589))

### ❤️ Thank You

- Christian Calabrese
- Luca Cavallaro

## 3.0.3 (2026-11-04)

### 🩹 Fixes

- Limit environment reviewers to six distinct teams ([#2495](https://github.com/pagopa/dx/pull/2495))

### ❤️ Thank You

- Andrea Grillo

## 3.0.2 (2026-10-15)

### 🩹 Fixes

- Restore the canonical DX ModuleName tag using the name in project.json, shared with Nx, instead of deriving it from the Terraform installation directory. ([#2364](https://github.com/pagopa/dx/pull/2364))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 3.0.1 (2026-09-04)

### 🩹 Fixes

- Replace deprecated property about repository security setting ([#2113](https://github.com/pagopa/dx/pull/2113))

### ❤️ Thank You

- Andrea Grillo

# 3.0.0 (2026-09-01)

### ⚠️  Breaking Changes

- Drop support for Terraform versions older than 1.14.0. The minimum required Terraform version is now 1.15.0, and it is suggested to use 1.16.0 or later. ([#2086](https://github.com/pagopa/dx/pull/2086))

### ❤️ Thank You

- Andrea Grillo

## 2.0.1 (2026-07-09)

### 🩹 Fixes

- Split legacy Terraform bootstrap tests into mocked unit and contract suites ([#1961](https://github.com/pagopa/dx/pull/1961))

### ❤️ Thank You

- Andrea Grillo

# 2.0.0 (2026-07-06)

### ⚠️  Breaking Changes

- Set Terraform minimum version to 1.14.0 ([#1940](https://github.com/pagopa/dx/pull/1940))

### ❤️ Thank You

- Andrea Grillo

## 1.4.1 (2026-07-02)

### 🩹 Fixes

- Add bootstrap CI environment ([#1905](https://github.com/pagopa/dx/pull/1905))

### ❤️ Thank You

- Copilot App @Copilot
- Marco Comi @kin0992
- Mario Mupo @mamu0

## 1.4.0 (2026-06-23)

### 🚀 Features

- Add automation-cd GitHub environment ([#1873](https://github.com/pagopa/dx/pull/1873))

### 🩹 Fixes

- Improve variable documentation ([#1891](https://github.com/pagopa/dx/pull/1891))

### ❤️ Thank You

- Andrea Grillo

## 1.3.1 (2026-05-27)

### 🩹 Fixes

- Suppress Trivy warning about public GitHub repositories ([#1794](https://github.com/pagopa/dx/pull/1794))

### ❤️ Thank You

- Andrea Grillo

## 1.3.0 (2026-04-27)

### 🚀 Features

- Add new environment for Bootstrap Identity configuration named "bootstrapper-ENV-cd" and update the related deployment policies to include this new environment. ([#1584](https://github.com/pagopa/dx/pull/1584))

### ❤️ Thank You

- Andrea Grillo
- Christian Calabrese
- Mario Mupo @mamu0

## 1.2.0 (2026-04-17)

### 🚀 Features

- When creating a new GitHub repository, the default branch is going to be created with an initial commit. ([#1574](https://github.com/pagopa/dx/pull/1574))

  This will make sure the branch exists and the branch protections are properly created.
  Before these changes, branch protections were created even though the branch to protect did not yet exist.

  After migrating to the new module version, the plan will show the creation of the default branch resource. This will not result in an error: the GitHub Terraform provider handles the case where the branch already exists by continuing execution rather than returning a failure (see [resource_github_branch.go](https://github.com/integrations/terraform-provider-github/blob/94f71cfc7bd1125c1faa3cee8aeca7ff7898cee3/github/resource_github_branch.go#L105-L106)).

### ❤️ Thank You

- Copilot @Copilot
- Marco Comi @kin0992

## 1.1.8 (2026-04-03)

### 🩹 Fixes

- Do not use the `has_downloads` attribute since it's been deprecated ([#1568](https://github.com/pagopa/dx/pull/1568))

### ❤️ Thank You

- Marco Comi @kin0992

## 1.1.7

### Patch Changes

- fd5eb9c: Remove the `security_and_analysis` block to prevent the `PATCH https://api.github.com/repos/pagopa/<repo-name>: 422` error

## 1.1.6

### Patch Changes

- e5bc61e: Update documentation with minor tweaks

## 1.1.5

### Patch Changes

- f8c8514: Remove prevent_destroy from github_branch_protection resource

## 1.1.4

### Patch Changes

- 2c0ec21: Fix link to the DX Monorepo Setup Guide

## 1.1.3

### Patch Changes

- cea4909: Remove `advanced_security` block since the feature is enabled by default on public repos.

  The module do not provide the creation of private repos, so this change will not affect existing users.
  This will fix an issue when using the module:

  ```text
  │ Error: PATCH https://api.github.com/repos/pagopa-dx/test-cli: 422 Advanced security is always available for public repos. []
  ```

- 676dfdc: Refactored all `github_repository_environment` resources to use `github_repository.this.name` instead of `var.repository.name` for the repository argument.
  This ensures proper Terraform dependency tracking and resolves issues with resource dependencies.

## 1.1.2

### Patch Changes

- 2b751a4: Update references to the new DX website from pagopa.github.io/dx to dx.pagopa.it

## 1.1.1

### Patch Changes

- 1b59a77: Move relevant documentation sections between azure-github-environment-bootstrap and github-environment-bootstrap modules documentation

## 1.1.0

### Minor Changes

- dbfcec2: Add has_issues flag to enable issues on the repository

## 1.0.0

### Major Changes

- 2cc91e0: **BREAKING CHANGE**: Add environment support and enhance GitHub Environment Bootstrap module

  This release introduces significant enhancements to the GitHub Environment Bootstrap module:

  ## New Features
  - **Multi-environment support**: Added `environments` field to support multiple deployment environments (dev, uat, prod, etc.)
  - **Enhanced GitHub environments**: The module now creates GitHub environments for all specified environments with proper deployment policies
  - **Improved deployment policies**: Better support for branch and tag-based deployment policies across environments

  ## Breaking Changes
  - **New required field**: The `environments` field is now available in the `repository` variable, defaulting to `["prod"]` for backward compatibility
  - **Environment-aware resources**: GitHub environments are now created per environment specified in the `environments` list

  ## Migration Guide

  ### Before (v0.x.x)

  ```hcl
  module "github_repository" {
    source = "pagopa-dx/github-environment-bootstrap/github"
    version = "~> 0.0"

    repository = {
      name                     = "my-repo"        # required
      description              = "My repository description" # required
      topics                   = ["terraform", "azure"]      # required
      reviewers_teams          = ["my-team"]      # required
      infra_cd_policy_branches = ["main"]         # optional
      opex_cd_policy_branches  = ["main"]         # optional
      app_cd_policy_branches   = ["main"]         # optional
      # environments was not supported
    }
  }
  ```

  ### After (v1.x.x)

  ```hcl
  module "github_repository" {
    source = "pagopa-dx/github-environment-bootstrap/github"
    version = "~> 1.0"

    repository = {
      name                     = "my-repo"        # required
      description              = "My repository description" # required
      topics                   = ["terraform", "azure"]      # required
      reviewers_teams          = ["my-team"]      # required
      infra_cd_policy_branches = ["main"]         # optional
      opex_cd_policy_branches  = ["main"]         # optional
      app_cd_policy_branches   = ["main"]         # optional
      environments             = ["dev", "uat", "prod"] # optional - specify all environments
    }
  }
  ```

  ### For single environment projects

  If you have a single environment project, the default behavior remains the same:

  ```hcl
  module "github_repository" {
    source = "pagopa-dx/github-environment-bootstrap/github"
    version = "~> 1.0"

    repository = {
      name                     = "my-repo"        # required
      description              = "My repository description" # required
      topics                   = ["terraform", "azure"]      # required
      reviewers_teams          = ["my-team"]      # required
      infra_cd_policy_branches = ["main"]         # optional
      opex_cd_policy_branches  = ["main"]         # optional
      app_cd_policy_branches   = ["main"]         # optional
      # environments defaults to ["prod"]         # optional
    }
  }
  ```

  ## New Resources Created

  For each environment specified in the `environments` list, the module now creates:
  - `github_repository_environment.infra_cd[env]`
  - `github_repository_environment.app_cd[env]`
  - `github_repository_environment.opex_cd[env]`
  - `github_repository_environment.infra_ci[env]`
  - `github_repository_environment.opex_ci[env]`

  With corresponding deployment policies for branches and tags.

  ## Migration Steps
  1. **Update your module version** to `~> 1.0`
  2. **Add the `environments` field** to your repository configuration if you need multiple environments
  3. **Run `terraform plan`** to see what new environments will be created
  4. **Apply the changes** to create the new environment-specific GitHub environments

  If you were previously using this module with the Azure GitHub Environment Bootstrap module, you should follow the migration guide in that module's changelog for the complete migration process.

## 0.1.1

### Patch Changes

- a08a2c9: Update some configuration with new optional variables

## 0.1.0

### Minor Changes

- 2b41393: Add packages write permissions to allow Docker images publishing

## 0.0.5

### Patch Changes

- d6f3537: Moved branch protection tests from the azure cloud specific bootstrap module

## 0.0.4

### Patch Changes

- 4fb5b12: Improve the descriptions of variables and outputs. Add missing descriptions where not provided.

## 0.0.3

### Patch Changes

- 25b3b23: Added repository id and name as outputs

## 0.0.2

### Patch Changes

- b0ea24f: First implementation
