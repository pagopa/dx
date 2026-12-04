## 0.2.3 (2026-12-04)

### 🩹 Fixes

- Emit a warning when `csp-login` exports the GitHub App token to later steps via `GITHUB_ENV` (default `export-github-token: "true"`). Set `export-github-token: "false"` and use the `github-token` output instead. Behavior is otherwise unchanged. ([#2603](https://github.com/pagopa/dx/pull/2603))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.2.2 (2026-10-23)

### 🚀 Features

- Add output-only GitHub App tokens to csp-login and scope validation credentials to Terraform plans instead of all subsequent steps. Existing callers retain job-wide GITHUB_TOKEN exports by default. ([#2401](https://github.com/pagopa/dx/pull/2401))

### ❤️ Thank You

- Marco Comi @kin0992

## 0.2.1 (2026-10-12)

### 🩹 Fixes

- Fix GitHub App login in csp-login. Bootstrapper Plan and Apply jobs now run in the bootstrapper-<env>-ci and bootstrapper-<env>-cd environments, which hold the GH_APP_* secrets, and pass them at job level. The action no longer writes an empty GITHUB_TOKEN when GitHub login is skipped. ([#2321](https://github.com/pagopa/dx/pull/2321))

### ❤️ Thank You

- Andrea Grillo

## 0.2.0 (2026-06-30)

### 🚀 Features

- Add support for GitHub Login, when `GH_APP_CLIENT_ID`, `GH_APP_KEY` and `GH_APP_INSTALLATION_ID` are found. ([#1897](https://github.com/pagopa/dx/pull/1897))

### ❤️ Thank You

- Copilot Autofix powered by AI @github-advanced-security[bot]
- Danilo Spinelli @gunzip
- Luca Cavallaro

## 0.1.2 (2026-06-23)

### 🩹 Fixes

- Upgrade actions/checkout reference in documentation ([#1882](https://github.com/pagopa/dx/pull/1882))

### ❤️ Thank You

- Andrea Grillo

## 0.1.1 (2026-05-19)

### 🩹 Fixes

- Update configure-aws-credentials from v4.0.2 to v6.1.1 (Node 24) ([#1753](https://github.com/pagopa/dx/pull/1753))

### ❤️ Thank You

- Copilot @Copilot
- Marco Comi @kin0992

## 0.1.0

### Minor Changes

- fd58eec: Export variable to integrate pipeline telemetry

## 0.0.1

### Patch Changes

- f2b0b68: First release of the csp-login action that automatizes AWS and Azure logins according to environment variables
