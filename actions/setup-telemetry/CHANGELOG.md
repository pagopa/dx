## 0.1.22 (2026-12-09)

### 🚀 Features

- Add optional shared operation IDs and job span names to setup-telemetry, and ([#2606](https://github.com/pagopa/dx/pull/2606))
  automatically report each job's final status from the action's post step.

### ❤️ Thank You

- Andrea Grillo

## 0.1.21 (2026-12-04)

### 🩹 Fixes

- Stop logging workspace-derived file paths to fix CodeQL clear-text-logging alerts ([#2616](https://github.com/pagopa/dx/pull/2616))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.1.20 (2026-10-08)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.1

## 0.1.19 (2026-09-22)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.0

## 0.1.18 (2026-09-01)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.3

## 0.1.17 (2026-07-28)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.2

## 0.1.15 (2026-07-02)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.0

## 0.1.14 (2026-06-25)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.1.0

## 0.1.13 (2026-06-18)

### 🩹 Fixes

- Fix telemetry export by using Azure Monitor exporters directly and flushing them during the action post step. Add telemetry spans to Terraform plan and apply workflows. ([#1833](https://github.com/pagopa/dx/pull/1833))

### ❤️ Thank You

- Mario Mupo @mamu0

## 0.1.12 (2026-06-09)

### 🧱 Updated Dependencies

- Updated @pagopa/azure-tracing to 0.5.3

## 0.1.11 (2026-06-04)

### 🧱 Updated Dependencies

- Updated @pagopa/azure-tracing to 0.5.2

## 0.1.10 (2026-05-05)

### 🧱 Updated Dependencies

- Updated @pagopa/azure-tracing to 0.5.1
- Updated @pagopa/eslint-config to 6.0.4

## 0.1.9 (2026-04-28)

### 🧱 Updated Dependencies

- Updated @pagopa/azure-tracing to 0.5.0

## 0.1.8 (2026-04-17)

### 🧱 Updated Dependencies

- Updated @pagopa/azure-tracing to 0.4.18
- Updated @pagopa/eslint-config to 6.0.3

## 0.1.7 (2026-04-08)

### 🩹 Fixes

- Set default value for Application Insights connection string ([#1566](https://github.com/pagopa/dx/pull/1566))

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot

## 0.1.6 (2026-04-03)

### 🩹 Fixes

- Upgrade node version to node24 ([#1567](https://github.com/pagopa/dx/pull/1567))

### ❤️ Thank You

- Andrea Grillo
- Copilot @Copilot
- Marco Comi

## 0.1.5

### Patch Changes

- 37cb5e9: Upgrade OpenTelemetry dependencies
- Updated dependencies [37cb5e9]
  - @pagopa/azure-tracing@0.4.14

## 0.1.4

### Patch Changes

- d634c90: Remove the `@azure/monitor-opentelemetry` and add `@pagopa/azure-tracing` dependency.

  By doing this, every time we update the internal `@pagopa/azure-tracing` package, we are propagating the
  changes to the `setup-telemetry` action as well.

## 0.1.3

### Patch Changes

- 66b392d: Update to support the newest version of @pagopa/eslint-config (eslint10, new rules)

## 0.1.2

### Patch Changes

- e0a3767: Upgrade dependencies

## 0.1.1

### Patch Changes

- 2d3d8fb: Update tsconfig base

## 0.1.0

### Minor Changes

- fd58eec: Initial action release
