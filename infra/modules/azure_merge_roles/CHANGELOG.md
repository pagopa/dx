## 3.1.0 (2026-11-30)

### 🚀 Features

- Add explicit control-plane action exclusions ([#2596](https://github.com/pagopa/dx/pull/2596))

### ❤️ Thank You

- Mario Mupo @mamu0

## 3.0.1 (2026-11-03)

### 🩹 Fixes

- Replace department CostCenter with DX specific ([#2478](https://github.com/pagopa/dx/pull/2478))

### ❤️ Thank You

- Andrea Grillo

# 3.0.0 (2026-10-29)

### ⚠️  Breaking Changes

- Allow AzureRM v5 alongside v4 and require Terraform >= 1.16.0. The Terraform floor is a major breaking change for the 18 modules marked major here. The VPN and Cosmos Account modules receive their major upgrade through CES-2366; their minor entries here cover dual-provider support and are superseded by that major bump. ([#2339](https://github.com/pagopa/dx/pull/2339))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 2.0.8 (2026-10-15)

### 🩹 Fixes

- Restore the canonical DX ModuleName tag using the name in project.json, shared with Nx, instead of deriving it from the Terraform installation directory. ([#2364](https://github.com/pagopa/dx/pull/2364))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 2.0.7 (2026-10-13)

### 🩹 Fixes

- Update internal examples and AzureRM constraints ([#2342](https://github.com/pagopa/dx/pull/2342))

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.1.1

### ❤️ Thank You

- Andrea Grillo

## 2.0.6 (2026-09-30)

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.1.0

## 2.0.5 (2026-09-16)

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.5

## 2.0.4 (2026-09-16)

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.4

## 2.0.3 (2026-09-15)

### 🩹 Fixes

- Update examples to target UAT environment ([#2192](https://github.com/pagopa/dx/pull/2192))

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.3

### ❤️ Thank You

- Andrea Grillo

## 2.0.2 (2026-09-08)

### 🩹 Fixes

- Update internal dependencies ([#2120](https://github.com/pagopa/dx/pull/2120))

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.2

### ❤️ Thank You

- Andrea Grillo

## 2.0.1 (2026-09-08)

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.1

# 2.0.0 (2026-09-01)

### ⚠️  Breaking Changes

- Drop support for Terraform versions older than 1.14.0. The minimum required Terraform version is now 1.15.0, and it is suggested to use 1.16.0 or later. ([#2086](https://github.com/pagopa/dx/pull/2086))

### 🧱 Updated Dependencies

- Updated modules-azure-storage-account to 4.0.0

### ❤️ Thank You

- Andrea Grillo

# 1.0.0 (2026-07-06)

### ⚠️  Breaking Changes

- Set Terraform minimum version to 1.14.0 ([#1940](https://github.com/pagopa/dx/pull/1940))

### ❤️ Thank You

- Andrea Grillo

## 0.1.3 (2026-06-30)

### 🩹 Fixes

- Update Go module dependencies used by Terraform module tests. ([#1916](https://github.com/pagopa/dx/pull/1916))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.1.2 (2026-05-08)

### 🩹 Fixes

- Exclude known deprecated permissions from the merged roles such as `Microsoft.Classic` ([#1718](https://github.com/pagopa/dx/pull/1718))

### ❤️ Thank You

- Christian Calabrese

## 0.1.1 (2026-05-08)

### 🩹 Fixes

- Fixed case where actions and not actions would contain the same permission causing duplicated keys errors. ([#1713](https://github.com/pagopa/dx/pull/1713))

### ❤️ Thank You

- Christian Calabrese

## 0.1.0 (2026-05-07)

### 🚀 Features

- Support optional additional_actions and additional_data_actions to extend merged custom roles with extra control-plane and data-plane permissions. ([#1708](https://github.com/pagopa/dx/pull/1708))

### ❤️ Thank You

- Christian Calabrese

## 0.0.1 (2026-05-07)

### 🩹 Fixes

- Upgrade dependencies ([#1699](https://github.com/pagopa/dx/pull/1699))

### ❤️ Thank You

- Danilo Spinelli @gunzip
- Marco Comi @kin0992

## 0.0.0

### Patch Changes

- Initial unreleased implementation of the Azure merge roles module.
