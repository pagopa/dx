## 0.0.16 (2026-12-18)

### 🩹 Fixes

- Bump dependencies ([#2656](https://github.com/pagopa/dx/pull/2656))

## 0.0.15 (2026-12-15)

### 🩹 Fixes

- Bump dependencies ([#2641](https://github.com/pagopa/dx/pull/2641))

## 0.0.14 (2026-11-25)

### 🚀 Features

- Let the DX runner register only its assigned label so it cannot accept legacy jobs ([#2574](https://github.com/pagopa/dx/pull/2574))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.0.13 (2026-11-17)

### 🚀 Features

- Use the GitHub App Client ID as the runner registration JWT issuer. ([#2446](https://github.com/pagopa/dx/pull/2446))

  ## Migration guide

  Before deploying this image, configure `GITHUB_APP_CLIENT_ID` for every GitHub App runner; `GITHUB_APP_ID` alone no longer authenticates this image. For Terraform-managed runners, provision `github-runner-app-client-id` in the common Key Vault and upgrade the runner module. PAT and registration-token authentication are unchanged.


### 🩹 Fixes

- Bump dependencies ([#2533](https://github.com/pagopa/dx/pull/2533))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 0.0.12 (2026-11-06)

### 🩹 Fixes

- Update patch version of GitHub base image ([#2505](https://github.com/pagopa/dx/pull/2505))

### ❤️ Thank You

- Andrea Grillo

## 0.0.11 (2026-10-08)

### 🩹 Fixes

- Upgrade GitHub base image to v2.338.0 ([#2312](https://github.com/pagopa/dx/pull/2312))

### ❤️ Thank You

- Andrea Grillo

## 0.0.10 (2026-09-02)

### 🩹 Fixes

- Split runner tool provisioning into a runner-only mise config. ([#2133](https://github.com/pagopa/dx/pull/2133))

### ❤️ Thank You

- Copilot App @Copilot
- Luca Cavallaro

## 0.0.9 (2026-09-01)

### 🚀 Features

- - Add `aws-cli` and `az-cli`, since the official CSP actions doesn't ship with their binnary ([#2088](https://github.com/pagopa/dx/pull/2088))
  - Add `jq`, which is required by our workflows scripts
  - Configure `tflint` and `pnpm` as `mise deps` backends

### ❤️ Thank You

- Luca Cavallaro

## 0.0.8 (2026-08-27)

### 🩹 Fixes

- Install libatomic in the runner image for pnpm compatibility. ([#2092](https://github.com/pagopa/dx/pull/2092))

### ❤️ Thank You

- Christian Calabrese

## 0.0.7 (2026-08-26)

### 🩹 Fixes

- Make mise user directories writable. Install `aws-cli`, `az-cli`, and `zip` through mise, and pin the upstream runner version and digest for automated updates. ([#2048](https://github.com/pagopa/dx/pull/2048))

### ❤️ Thank You

- Christian Calabrese
- Copilot App @Copilot

## 0.0.6 (2026-08-05)

### 🩹 Fixes

- Support GitHub App authentication in the runner entrypoint. ([#2039](https://github.com/pagopa/dx/pull/2039))

### ❤️ Thank You

- Christian Calabrese
- Copilot App @Copilot

## 0.0.5 (2026-08-04)

### 🩹 Fixes

- Mark self-hosted-runner as public to publish the Docker image in release pipeline. ([#2036](https://github.com/pagopa/dx/pull/2036))

### ❤️ Thank You

- Christian Calabrese

## 0.0.4 (2026-08-04)

### 🩹 Fixes

- Add mise to the DX self-hosted runner image and move cloud CLI provisioning to repository mise configurations ([#2032](https://github.com/pagopa/dx/pull/2032))

### ❤️ Thank You

- Christian Calabrese
- Copilot App @Copilot

## 0.0.2

### Patch Changes

- 2db0a80: Fix InvalidDefaultArgInFrom error on docker build
