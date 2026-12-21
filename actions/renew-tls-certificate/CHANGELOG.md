## 0.0.11 (2026-12-21)

### 🩹 Fixes

- Keep the private keys used during TLS renewal in a private temporary folder and protect the uploaded certificate bundle with a one-time password. ([#2660](https://github.com/pagopa/dx/pull/2660))

  Move the Let's Encrypt credentials for every consuming job into its protected `{environment}-cd` environment before removing repository copies or revoking that repository's access to organization copies. See the [migration guide](https://dx.pagopa.it/docs/pipelines/release-azure-certificate/#prerequisites).

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.0.10 (2026-10-28)

### 🩹 Fixes

- Install Python 3.12.15 for certificate renewal, with Linux x64 builds available for both Ubuntu 24.04 and 26.04. ([#2415](https://github.com/pagopa/dx/pull/2415))

  Historical credential-free checks passed on Ubuntu 24.04 and 26.04 with Python
  3.12.15, covering TLS imports, CSR generation, and PFX conversion. These checks
  do not certify real certificate renewal, Azure/ACME integration, deployments, or
  end-to-end consumer compatibility. No diagnostic scripts or workflows are shipped.

### ❤️ Thank You

- Christian Calabrese

## 0.0.9 (2026-10-21)

### 🩹 Fixes

- Bump dependencies ([#2391](https://github.com/pagopa/dx/pull/2391))

## 0.0.8 (2026-10-08)

### 🩹 Fixes

- Refresh the Python dependency locks. Upgrade the uv workspace lock shared by harbor-bench and harbor-copilot (litellm, fastapi, starlette, uvicorn, pydantic, cryptography, and other transitive dependencies), and regenerate the hash-locked renew-tls-certificate requirements (cryptography 50.0.2, azure-identity 1.26.0, jwcrypto 1.6.1, msal 1.39.0, requests 2.34.2, pyjwt 2.15.1, and other transitive updates). ([#2322](https://github.com/pagopa/dx/pull/2322))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.0.7 (2026-10-01)

### 🩹 Fixes

- Update PyJWT dependency ([#2283](https://github.com/pagopa/dx/pull/2283))
- Update PyJWT and urllib3 dependencies ([#2285](https://github.com/pagopa/dx/pull/2285))

### ❤️ Thank You

- Danilo Spinelli

## 0.0.6 (2026-09-08)

### 🩹 Fixes

- Bump cryptography from 48.0.1 to 50.0.0 (with msal from 1.35.0 to 1.38.0 to keep the pinned set resolvable) in the renew-tls-certificate action requirements, and setuptools from 80.9.0 to 83.0.0 in the harbor-bench and harbor-copilot Python packages. ([#2157](https://github.com/pagopa/dx/pull/2157))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.0.5 (2026-08-04)

### 🩹 Fixes

- Upgrade actions ([#2018](https://github.com/pagopa/dx/pull/2018))

### ❤️ Thank You

- Copilot @Copilot
- Marco Comi @kin0992

## 0.0.4 (2026-07-06)

### 🩹 Fixes

- Run renew TLS certificate smoke tests in PR validation ([#1928](https://github.com/pagopa/dx/pull/1928))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.0.3 (2026-06-30)

### 🩹 Fixes

- Add deterministic CI coverage for the TLS renewal action and introduce an end-to-end test for the action with Let's Encrypt staging. ([#1874](https://github.com/pagopa/dx/pull/1874))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 0.0.2 (2026-06-23)

### 🩹 Fixes

- Upgrade actions/checkout reference in documentation ([#1882](https://github.com/pagopa/dx/pull/1882))

### ❤️ Thank You

- Andrea Grillo

## 0.0.1

### Patch Changes

- 3db1fdb: Initial release
