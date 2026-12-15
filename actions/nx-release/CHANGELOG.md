## 0.3.17 (2026-12-15)

### 🩹 Fixes

- Document how Docker publishes use the npmrc configured by `setup-npm-registry`. ([#2640](https://github.com/pagopa/dx/pull/2640))

### ❤️ Thank You

- Luca Cavallaro

## 0.3.16 (2026-10-21)

### 🩹 Fixes

- nx-release now uses the shared setup-npm-registry action instead of writing the GitHub Packages credential to the npmrc inline. The publish step passes the workflow token to the action and no longer exports `NODE_AUTH_TOKEN` or `NPM_CONFIG_USERCONFIG` itself. ([#2374](https://github.com/pagopa/dx/pull/2374))
- Pass the workflow token to `setup-npm-registry` through its new `token` input and drop the `NODE_AUTH_TOKEN` and `NPM_CONFIG_USERCONFIG` exports from the publish step. The action now prepares and exports the npmrc itself, so the publish step only runs the release. ([#2383](https://github.com/pagopa/dx/pull/2383))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.3.15 (2026-10-08)

### 🩹 Fixes

- Update dependencies ([#2319](https://github.com/pagopa/dx/pull/2319))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.1

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.3.14 (2026-10-06)

### 🩹 Fixes

- Allow Nx Release to publish packages to GitHub Packages. ([#2301](https://github.com/pagopa/dx/pull/2301))

### ❤️ Thank You

- Luca Cavallaro

## 0.3.13 (2026-09-24)

### 🩹 Fixes

- Speed up release tag and GitHub Release sync by batching remote lookups ([#2261](https://github.com/pagopa/dx/pull/2261))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.3.12 (2026-09-22)

### 🩹 Fixes

- Route Docker image releases through inferred Nx publishers, including private ([#2225](https://github.com/pagopa/dx/pull/2225))
  JavaScript projects that must not be published to npm.

### ❤️ Thank You

- Christian Calabrese

## 0.3.11 (2026-09-22)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.0

## 0.3.10 (2026-09-11)

### 🩹 Fixes

- Bump `js-yaml` from 4.3.1 to 4.3.2, picking up the fix for GHSA-2883-xcg3-v3hh (unbounded CPU usage when merging empty mappings). ([#2178](https://github.com/pagopa/dx/pull/2178))

### ❤️ Thank You

- Copilot App @Copilot
- Danilo Spinelli @gunzip

## 0.3.9 (2026-09-01)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.3

## 0.3.8 (2026-07-28)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.2

## 0.3.6 (2026-07-02)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.0

## 0.3.5 (2026-06-25)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.1.0

## 0.3.4 (2026-06-23)

### 🩹 Fixes

- Upgrade actions/checkout reference in documentation ([#1882](https://github.com/pagopa/dx/pull/1882))

### ❤️ Thank You

- Andrea Grillo

## 0.3.3 (2026-06-23)

### 🩹 Fixes

- Upgrade actions/setup-node reference in documentation ([#1885](https://github.com/pagopa/dx/pull/1885))

### ❤️ Thank You

- Andrea Grillo

## 0.3.2 (2026-06-09)

### 🩹 Fixes

- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))
- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.3.1 (2026-05-25)

### 🩹 Fixes

- Ensure that each new tag is pushed individually to allow GitHub workflows to trigger for each tag, as GitHub does not create tag push events when more than three tags are pushed in a single operation. ([#1790](https://github.com/pagopa/dx/pull/1790))

### ❤️ Thank You

- Christian Calabrese

## 0.3.0 (2026-05-25)

### 🚀 Features

- Use GitHub App for GitHub authentication instead of a PAT ([#1781](https://github.com/pagopa/dx/pull/1781))

### ❤️ Thank You

- Christian Calabrese
- Copilot Autofix powered by AI @github-advanced-security[bot]

## 0.2.0 (2026-05-08)

### 🚀 Features

- Update the authentication method to use a GitHub App instead of a PAT token ([#1721](https://github.com/pagopa/dx/pull/1721), [#1720](https://github.com/pagopa/dx/issues/1720))

### ❤️ Thank You

- Andrea Grillo
- Mario Mupo @mamu0

## 0.1.1 (2026-05-05)

### 🩹 Fixes

- Upgrade some dependencies ([#1690](https://github.com/pagopa/dx/pull/1690))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.4

### ❤️ Thank You

- Marco Comi @kin0992

## 0.1.0 (2026-04-29)

### 🚀 Features

- Add managed PR warnings for missing version plans ([#1651](https://github.com/pagopa/dx/pull/1651))

  The validation flow can now run `nx release plan:check` on regular pull
  requests and post or remove a managed warning comment based on the result.

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.0.3 (2026-04-17)

### 🩹 Fixes

- Suppress noisy 404 logs from Octokit when release tags are missing. ([#1632](https://github.com/pagopa/dx/pull/1632))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.3

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.0.2

### Patch Changes

- 44b3eab: Switch release mode detection from GitHub event type to `.nx/version-plans` directory state on push to main; remove `::notice::` annotations; use `npx nx` for all Nx commands; make PR body generic (no npm reference)

## 0.0.1

### Patch Changes

- bf3fc4e: Adds a new GitHub Action for Nx releases.
  It automatically creates or updates a 'Version Packages' Pull Request whenever new version plan files are added to .nx/version-plans.
  Upon merging this PR, the action handles Git tagging, creates GitHub Releases, and publishes to npm.
