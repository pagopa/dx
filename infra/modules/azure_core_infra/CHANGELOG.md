## 8.1.0 (2026-11-30)

### 🚀 Features

- Remove Storage account listKeys from the Infra CD subscription role without RBAC admin. ([#2597](https://github.com/pagopa/dx/pull/2597))

  The custom role is updated in place; no consumer configuration change is expected.

### ❤️ Thank You

- Mario Mupo @mamu0

## 8.0.1 (2026-11-25)

### 🩹 Fixes

- Ignore Log Analytics workspace SKU changes after creation, allowing workspaces to be linked to a dedicated cluster. ([#2591](https://github.com/pagopa/dx/pull/2591))

### ❤️ Thank You

- Andrea Grillo

# 8.0.0 (2026-11-25)

### ⚠️  Breaking Changes

- Support AzureRM v5 in Core Infra ([#2473](https://github.com/pagopa/dx/pull/2473))

  ## Migration guide

  1. Update the A zureRM provider constraint to `~> 5.0`, and use Terraform `>= 1.16.0`.
  2. Run `terraform init -upgrade` in the consuming root module.
  3. Review the complete plan before applying, no changes are expected.

### ❤️ Thank You

- Andrea Grillo

## 7.1.0 (2026-11-18)

### 🚀 Features

- This update provides the roles needed to enable Bootstrap's ([#2508](https://github.com/pagopa/dx/pull/2508))
  `terraform_state_container_access` option for CI/CD access to individual state
  containers. The new roles let Infra CI read infrastructure without granting
  storage-account key access, and Infra CD deploy without subscription-wide
  permission management. Existing Bootstrap configurations keep their permissions.

### ❤️ Thank You

- Mario Mupo @mamu0

## 7.0.2 (2026-11-17)

### 🩹 Fixes

- Normalize internal files ([#2496](https://github.com/pagopa/dx/pull/2496))
- Update module documentation after internal modules folder rename. ([#2531](https://github.com/pagopa/dx/pull/2531))

### ❤️ Thank You

- Andrea Grillo
- Danilo Spinelli @gunzip

## 7.0.1 (2026-11-03)

### 🩹 Fixes

- Replace department CostCenter with DX specific ([#2478](https://github.com/pagopa/dx/pull/2478))

### ❤️ Thank You

- Andrea Grillo

# 7.0.0 (2026-10-28)

### ⚠️  Breaking Changes

- Raise Terraform to 1.16 and remove the redundant empty service-endpoints argument from the VPN subnet. ([#2327](https://github.com/pagopa/dx/pull/2327))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 6.0.7 (2026-10-15)

### 🩹 Fixes

- Restore the canonical DX ModuleName tag using the name in project.json, shared with Nx, instead of deriving it from the Terraform installation directory. ([#2364](https://github.com/pagopa/dx/pull/2364))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 6.0.6 (2026-10-13)

### 🩹 Fixes

- Update internal examples and AzureRM constraints ([#2342](https://github.com/pagopa/dx/pull/2342))

### ❤️ Thank You

- Andrea Grillo

## 6.0.5 (2026-09-30)

### 🩹 Fixes

- Configure storage account private DNS zone resource groups in examples and test setup ([#2270](https://github.com/pagopa/dx/pull/2270))

### ❤️ Thank You

- Christian Calabrese

## 6.0.4 (2026-09-23)

### 🩹 Fixes

- Grant the Infra CI merged role the permissions Terraform needs to refresh Static Web Apps and App Configuration. ([#2242](https://github.com/pagopa/dx/pull/2242))

  The `azurerm` provider reads the computed secrets of both resources on every plan (`staticSites/listSecrets` and `configurationStores/listKeys`), so once a repository creates a Static Web App or an App Configuration store, the next plan fails with a 403 under the Infra CI identity. Add the `PagoPA Static Web Apps List Secrets` role and the App Configuration `listKeys` action to `DX Infra CI Resource Groups`.

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 6.0.3 (2026-09-16)

### 🩹 Fixes

- Update example Terraform state backends from the DEV environment to UAT. ([#2204](https://github.com/pagopa/dx/pull/2204))

### ❤️ Thank You

- Andrea Grillo
- Copilot App @Copilot

## 6.0.2 (2026-09-08)

### 🩹 Fixes

- Update internal dependencies ([#2120](https://github.com/pagopa/dx/pull/2120))

### ❤️ Thank You

- Andrea Grillo

## 6.0.1 (2026-09-08)

### 🩹 Fixes

- Change Tests environment to UAT ([#2123](https://github.com/pagopa/dx/pull/2123))

### ❤️ Thank You

- Krusty93
- Mario Mupo @mamu0

# 6.0.0 (2026-09-01)

### ⚠️  Breaking Changes

- Drop support for Terraform versions older than 1.14.0. The minimum required Terraform version is now 1.15.0, and it is suggested to use 1.16.0 or later. ([#2086](https://github.com/pagopa/dx/pull/2086))

### ❤️ Thank You

- Andrea Grillo

## 5.0.1 (2026-08-26)

### 🩹 Fixes

- Read module tags from module manifests ([#2053](https://github.com/pagopa/dx/pull/2053))

### ❤️ Thank You

- Christian Calabrese

# 5.0.0 (2026-07-06)

### ⚠️  Breaking Changes

- Set Terraform minimum version to 1.14.0 ([#1940](https://github.com/pagopa/dx/pull/1940))

### ❤️ Thank You

- Andrea Grillo

## 4.4.0 (2026-06-25)

### 🚀 Features

- Allow to enable IP masking in Application Insights ([#1880](https://github.com/pagopa/dx/pull/1880))

### ❤️ Thank You

- Andrea Grillo

## 4.3.0 (2026-06-23)

### 🚀 Features

- Allow to enable IP masking in Application Insights ([#1879](https://github.com/pagopa/dx/pull/1879))

### ❤️ Thank You

- Andrea Grillo
- Christian Calabrese

## 4.2.1 (2026-05-11)

### 🩹 Fixes

- Relocate custom roles to a dedicated submodule for better accessibility from repositories that don't need the entire azure-core-infra resources. ([#1731](https://github.com/pagopa/dx/pull/1731))

### ❤️ Thank You

- Christian Calabrese

## 4.2.0 (2026-05-07)

### 🚀 Features

- Added required networking and API Management permissions to infra CI and infra CD merged custom roles ([#1676](https://github.com/pagopa/dx/pull/1676), [#1684](https://github.com/pagopa/dx/issues/1684))

### ❤️ Thank You

- Christian Calabrese

## 4.1.2 (2026-05-07)

### 🩹 Fixes

- Set the required three availability zones on the VPN gateway public IPs so the module converges on the zone-redundant layout required by the v4 VPN gateway. ([#1702](https://github.com/pagopa/dx/pull/1702))

  This change can replace the VPN public IPs and the gateway in stacks that still need to converge, so apply it during a maintenance window.

### ❤️ Thank You

- Christian Calabrese

## 4.1.1 (2026-05-05)

### 🩹 Fixes

- Prefix merged custom role names with the Azure subscription display name to avoid tenant-wide name collisions across subscriptions. ([#1693](https://github.com/pagopa/dx/pull/1693))

### ❤️ Thank You

- Christian Calabrese

## 4.1.0 (2026-05-05)

### 🚀 Features

- Add merged custom roles in the core infrastructure module for App CI, App CD, Infra CI, Infra CD, and Function App storage access. ([#1684](https://github.com/pagopa/dx/pull/1684))

  ## Migration Guide

  When you apply the upgrade, Terraform will create new merged custom roles at subscription scope. In practice this change is expected to produce creates only, because the RBAC model is being introduced centrally in the core infrastructure module.

  The main operational prerequisite is sequencing: apply this upgrade before upgrading the bootstrap or Function App modules that assign these merged roles.

  The main operational risk is limited to Azure RBAC propagation after the apply itself: newly created role definitions may not be immediately available for dependent role assignments, so dependent module upgrades may need to wait a short time before they are applied.

### ❤️ Thank You

- Christian Calabrese

# 4.0.0 (2026-04-22)

### ⚠️  Breaking Changes

- Support only the new VPN SKU `VpnGw2AZ` and remove the previous non-AZ SKUs. `VpnGw2AZ` is now the only supported option and is used by the `default` VPN use case. ([#1658](https://github.com/pagopa/dx/pull/1658))

  ## Migration guide

  Version 4 changes the VPN gateway created by `pagopa-dx/azure-core-infra/azurerm`:

  - In v3, `vpn_use_case = "default"` created a Generation 1 gateway with SKU `VpnGw1`.
  - In v3, `vpn_use_case = "high_availability"` created a Generation 2 gateway with SKU `VpnGw2`.
  - In v3, `vpn_enabled` defaulted to `false`.
  - In v4, only `vpn_use_case = "default"` is supported and it creates a Generation 2 zone-redundant gateway with SKU `VpnGw2AZ`.
  - In v4, `vpn_enabled` defaults to `true`.

  To migrate from v3 to v4:

  1. Update the module version constraint from `~> 3.0` to `~> 4.0`.
  2. Update the `azurerm` provider in the consuming stack to version `4.62.0` or newer.
  3. If you do not want the module to provision a VPN, set `vpn_enabled = false` explicitly in the consuming stack. In v4, omitting this variable enables the VPN by default.
  4. If your configuration sets `vpn_use_case = "high_availability"`, remove it or replace it with `vpn_use_case = "default"`.
  5. Run `terraform init -upgrade` in the stack that consumes the module, then run `terraform plan`.
  6. Review the plan carefully: moving from `VpnGw1` or `VpnGw2` to `VpnGw2AZ` can require changes to the Azure VPN gateway and its related public IPs. If the plan shows a replacement, schedule a maintenance window before applying it.
  7. Apply the plan.

  Example:

  ```hcl
  terraform {
  	required_providers {
  		azurerm = {
  			source  = "hashicorp/azurerm"
  			version = "~> 4.62"
  		}
  	}
  }

  module "azure" {
  	source  = "pagopa-dx/azure-core-infra/azurerm"
  	version = "~> 4.0"

  	environment = local.azure_environment

  	tags = local.tags
  }
  ```

### ❤️ Thank You

- Christian Calabrese

## 3.1.1 (2026-04-02)

### 🩹 Fixes

- Ignore DDoS protection plan in VNet ([#1560](https://github.com/pagopa/dx/pull/1560))

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot

## 3.1.0 (2026-04-02)

### 🚀 Features

- The Azure core module now creates the private DNS zone for Managed Redis resources. ([#1555](https://github.com/pagopa/dx/pull/1555))

### ❤️ Thank You

- Andrea Grillo
- Christian Calabrese
- Copilot @Copilot

## 3.0.0

### Major Changes

- 6cd97ee: Migrate GitHub runner Container App Environment (CAE) to Workload Profiles. It will be asked for CAE replacement.

  ## Migration Guide
  - Delete all the jobs hosted on the CAE
  - Apply this new version to replace the Consumption CAE with the new Workload Profile CAE.
  - Re-apply bootstrapper modules in repositories that had the self-hosted runner in the old CAE

## 2.3.2

### Patch Changes

- ada5499: Add delegation to GitHub runner subnet as required by Container App Environment with Workload Profiles

## 2.3.1

### Patch Changes

- 8f7ca94: Align examples

## 2.3.0

### Minor Changes

- 442cb22: Add private endpoint for AppConfiguration service

## 2.2.4

### Patch Changes

- 70fd2a5: Replace azurerm keyvault's deprecated property "enable_rbac_authorization" with "rbac_authorization_enabled"

## 2.2.3

### Patch Changes

- a441444: # How to use these values

  These values can be used to configure other Azure resources that require subscription or tenant IDs.

  If you already use the `azure_core_values_exporter`:
  1. Remove from your configuration:
     ```hcl
     data "azurerm_subscription" "current" {}
     ```
     or
     ```hcl
     data "azurerm_client_config" "current" {}
     ```
  2. Replace:

  ```hcl
  subscription_id = data.azurerm_subscription.current.id
  tenant_id       = data.azurerm_client_config.current.tenant_id
  ```

  with:

  ```hcl
  subscription_id = module.<exporter>.subscription_id
  tenant_id       = module.<exporter>.tenant_id
  ```

## 2.2.2

### Patch Changes

- 707b5cf: Add dns_forwarder outputs

## 2.2.1

### Patch Changes

- 330fce6: Fix virtual network gateway generation and sku

## 2.2.0

### Minor Changes

- eb14f05: Rewrite VPN and DNS forwarder IaC from external module to plain resources

## 2.1.4

### Patch Changes

- b3293b3: Add DNS Private Zone for API Management

## 2.1.3

### Patch Changes

- d75ce50: Address two issues with generated names:
  - `instance_number` variable was not used to generate resource name, causing all instances to have the same name when multiple instances were created
    - affected components: VPN Gateway and NAT Gateway
  - the Entra ID application name was not using the `prefix` variable, replaced by `dx` hardcoded value
    - affected components: VPN Gateway

## 2.1.2

### Patch Changes

- 8635473: Disable purge protection on KeyVault created in non-prod environment

## 2.1.1

### Patch Changes

- 9ffff21: Resolved typos inside examples

## 2.1.0

### Minor Changes

- c93e73f: Add application insights resource

## 2.0.0

### Major Changes

- a08a2c9: Remove CIDR variables, found automatically with pagopa-dx found cidr resource

## 1.0.10

### Patch Changes

- 9b8c061: Add opex resource group

## 1.0.9

### Patch Changes

- 2c0cd45: Add log analytics workspace and resource groups ids outputs

## 1.0.8

### Patch Changes

- dd9a39d: Remove Application Insights private DNS zones. The simple addition of these dns zones makes public application insights unreachable.

## 1.0.7

### Patch Changes

- e73a238: Add module version tag

## 1.0.6

### Patch Changes

- 80e7bd3: Add azure monitor private link service private dns zones

## 1.0.5

### Patch Changes

- 4fb5b12: Improve the descriptions of variables and outputs. Add missing descriptions where not provided.

## 1.0.4

### Patch Changes

- d6f755a: Replace naming convention module with provider functions

## 1.0.3

### Patch Changes

- 0ceea35: Update Core Infra module README.md to follow guide lines

## 1.0.2

### Patch Changes

- 7d552d4: Update reference to Azure Naming Convention Module

## 1.0.1

### Patch Changes

- d29a1f4: Add azure container app private DNS zone support

## 1.0.0

### Major Changes

- 23c8afe: Replace azurermv3 support with azurermv4

  ## Migration guide

  Update your Terraform configuration from azurerm v3 to azurerm v4, and make sure your Terraform version is above or equal to 1.9.

  Remember that azurerm v4 requires you to set in your local CLI profile the following environment variable:
  - `ARM_SUBSCRIPTION_ID`: with the id of the subscription you want to work with

## 0.0.5

### Patch Changes

- 16ecc30: Using a common resource group in terraform tests
- 0fc4eec: Added tier variable into cosmos account module
- 145a6b9: Fixed naming convention for runner and added new example for develop environment with APIM, Cosmos and storage

## 0.0.4

### Patch Changes

- 8dda982: Add a description in the package.json file

## 0.0.3

### Patch Changes

- 1d56ff3: Relative module referencing substituted with terraform registry referencing

## 0.0.2

### Patch Changes

- a39432e: Added GitHub Runner and Log Analytics configuration

## 0.0.1

### Patch Changes

- b8b6c28: Added common_environment module for base environment
