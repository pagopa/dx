## 0.1.11 (2026-12-15)

### 🚀 Features

- Forward the file configured by `setup-npm-registry` to Docker builds and publishes as the `npmrc` BuildKit secret when `NPM_CONFIG_USERCONFIG` is set, so Dockerfiles can install packages from GitHub Packages. ([#2640](https://github.com/pagopa/dx/pull/2640))

  To use it, mount the secret at the npmrc path on the install step:

  ```dockerfile
  RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
      pnpm install --frozen-lockfile
  ```

### ❤️ Thank You

- Luca Cavallaro

## 0.1.10 (2026-11-18)

### 🩹 Fixes

- Bootstrap the scaffold on pnpm 12: `dx init` pins `corepack use pnpm@12`, and the DX Nx plugins install with the `gh:` prefix in the version slot (`@pagopa/nx-docker@gh:latest`), since pnpm 12 rejects the prefix-first form. The generated `pnpm-workspace.yaml` needs no change. ([#2550](https://github.com/pagopa/dx/pull/2550))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.1.9 (2026-11-04)

### 🩹 Fixes

- Bump dependencies to address security advisories ([#2492](https://github.com/pagopa/dx/pull/2492))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.1.8 (2026-10-14)

### 🩹 Fixes

- Publish @pagopa/nx-docker to GitHub Packages ([#2349](https://github.com/pagopa/dx/pull/2349))

### ❤️ Thank You

- Luca Cavallaro

## 0.1.7 (2026-10-09)

### 🚀 Features

- Rename the Docker Nx plugin to `@pagopa/nx-docker`. Replace the previous package dependency, Nx plugin registration, executor prefixes, and release version-actions references with the new name. ([#2308](https://github.com/pagopa/dx/pull/2308))

### ❤️ Thank You

- Luca Cavallaro

## 0.1.6 (2026-10-08)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.1

## 0.1.5 (2026-09-22)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.0

## 0.1.4 (2026-09-01)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.3

## 0.1.3 (2026-08-28)

### 🩹 Fixes

- Use a single platform for local Docker builds. ([#2091](https://github.com/pagopa/dx/pull/2091))

### ❤️ Thank You

- Christian Calabrese

## 0.1.2 (2026-07-28)

### 🩹 Fixes

- Infer Docker run targets without Nx Docker release prompts. ([#2019](https://github.com/pagopa/dx/pull/2019))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.2

### ❤️ Thank You

- Christian Calabrese