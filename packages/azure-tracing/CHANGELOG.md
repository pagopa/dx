## 0.5.14 (2026-12-04)

### 🩹 Fixes

- Update @azure/identity to 4.14.1 ([#2616](https://github.com/pagopa/dx/pull/2616))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.13 (2026-11-18)

### 🚀 Features

- Add SamplingExemptionsLogRecordProcessor to keep errors and exempt custom events when trace-based log sampling is enabled ([#2540](https://github.com/pagopa/dx/pull/2540))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.12 (2026-11-17)

### 🚀 Features

- Accept partial Azure Monitor options in `initAzureMonitor`, merged over the environment-derived defaults instead of replacing them. ([#2539](https://github.com/pagopa/dx/pull/2539))

  **Behavior change**: the second argument of `initAzureMonitor` is now a **partial override**, not a complete configuration. The environment is parsed and validated on every call, so an invalid environment variable throws even when a complete configuration is passed, and the environment-derived defaults (live metrics, sampling ratio, `tracesPerSecond`, the Entra ID credential) are always applied. Overriding a single group (for example only `azureMonitorExporterOptions.connectionString`) therefore also keeps the environment `samplingRatio`, instead of falling back to the Azure Monitor SDK default. Properties explicitly set to `undefined` are ignored and do not shadow the environment values, at the top level and as direct members of the merged option groups (the filtering is not recursive). `APPLICATIONINSIGHTS_ENTRA_ID_AUTH_ENABLED` is now matched case-insensitively and any value other than `true` disables Entra ID authentication instead of failing validation. `AzureMonitorOptionsOverride` is now exported from `@pagopa/azure-tracing/azure-monitor`.

  ## Migration guide

  The signature is source compatible: a complete `AzureMonitorOpenTelemetryOptions` still satisfies `AzureMonitorOptionsOverride`, so no code change is required to upgrade.

  No action is required for callers that already pass the connection string, a sampling ratio and an explicit `tracesPerSecond`. Audit the following only if you relied on the old "options replace everything" behavior:

  - the trace rate limit: the environment-derived `tracesPerSecond: 0` turns off the Azure Monitor SDK default of `5` traces per second, and a positive `tracesPerSecond` takes precedence over `samplingRatio`. A caller that omitted `tracesPerSecond` therefore switches from rate-limited to percentage sampling: with `samplingRatio: 1` it exports every trace and can raise ingestion substantially. Pass `tracesPerSecond: 5` in the override to keep the previous rate-limited mode;
  - the sampling ratio: when you do not pass `samplingRatio`, the value now comes from `APPINSIGHTS_SAMPLING_PERCENTAGE` (default `5` → `0.05`) instead of the Azure Monitor SDK default `1` (100%);
  - the environment variables you previously passed only in code (`APPLICATIONINSIGHTS_CONNECTION_STRING`, `APPINSIGHTS_SAMPLING_PERCENTAGE`) are now read and validated on every call, so a malformed one throws at startup instead of being ignored;
  - the environment-derived `enableLiveMetrics: true` and the `DefaultAzureCredential` (when `APPLICATIONINSIGHTS_ENTRA_ID_AUTH_ENABLED=true`) are applied even when you pass options.

  Two callers in the `pagopa` organization pass options and neither relied on the replaced configuration, but the `io-growth` telemetry adapter omits `tracesPerSecond`, so it is subject to the rate limit change: with its `samplingRatio: 1` it now exports every trace instead of at most five traces per second.


### 🩹 Fixes

- Bump @azure/monitor-opentelemetry to 1.21.0 and align the OpenTelemetry SDK on its release train, restoring Live Metrics and Redis v6 auto-instrumentation. ([#2530](https://github.com/pagopa/dx/pull/2530))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.11 (2026-11-04)

### 🩹 Fixes

- Bump dependencies to address security advisories ([#2492](https://github.com/pagopa/dx/pull/2492))

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.10 (2026-10-08)

### 🩹 Fixes

- Update dependencies ([#2319](https://github.com/pagopa/dx/pull/2319))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.1

### ❤️ Thank You

- Danilo Spinelli @gunzip

## 0.5.9 (2026-09-22)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 7.0.0

## 0.5.8 (2026-09-01)

### 🩹 Fixes

- Upgrade dependencies ([#2080](https://github.com/pagopa/dx/pull/2080))
- Upgrade TypeScript dependencies. ([#2080](https://github.com/pagopa/dx/pull/2080))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.3

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.7 (2026-07-28)

### 🩹 Fixes

- Upgrade dependencies ([#2015](https://github.com/pagopa/dx/pull/2015))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.2

### ❤️ Thank You

- Marco Comi @kin0992

## 0.5.5 (2026-07-02)

### 🩹 Fixes

- Upgrade JavaScript dependencies (minor and patch updates) ([#1917](https://github.com/pagopa/dx/pull/1917))

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.2.0

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.4 (2026-06-25)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.1.0

## 0.5.3 (2026-06-09)

### 🩹 Fixes

- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))
- Upgrade dependencies ([#1818](https://github.com/pagopa/dx/pull/1818))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.2 (2026-06-04)

### 🩹 Fixes

- Add integration tests. ([#1796](https://github.com/pagopa/dx/pull/1796))

### ❤️ Thank You

- Copilot @Copilot
- Danilo Spinelli @gunzip

## 0.5.1 (2026-05-05)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.4

## 0.5.0 (2026-04-28)

### 🚀 Features

- Add Microsoft Entra ID (Managed Identity) authentication support via `APPLICATIONINSIGHTS_ENTRA_ID_AUTH_ENABLED` env var.  ([#1630](https://github.com/pagopa/dx/pull/1630))

  Connection-string-only auth remains the default for backward compatibility but is now deprecated and will be removed in the next major release. Set `APPLICATIONINSIGHTS_ENTRA_ID_AUTH_ENABLED=true` to adopt the new secure authentication.

### ❤️ Thank You

- Marco Comi @kin0992

## 0.4.18 (2026-04-17)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.3

## 0.4.17 (2026-04-01)

### 🧱 Updated Dependencies

- Updated @pagopa/eslint-config to 6.0.2

# @pagopa/azure-tracing

## 0.4.16

### Patch Changes

- 1e7587e: Fix missing CosmosDB HTTP dependency telemetry in ESM environments caused by an `import-in-the-middle` version mismatch introduced by PR #1485.

  **Root cause**: When `import-in-the-middle` (iitm) is upgraded independently of `@azure/monitor-opentelemetry`, multiple incompatible iitm versions coexist in the dependency tree. Each iitm version has completely isolated internal state, so the ESM hook loader registered by `@pagopa/azure-tracing` (using its direct iitm dep) is incompatible with the hooks registered by `@azure/monitor-opentelemetry`'s built-in `HttpInstrumentation`. The HTTP hooks never reach the active ESM loader, silently dropping all `http`/`https` spans — including CosmosDB calls.

  **Fix**: The direct `import-in-the-middle` dependency in `@pagopa/azure-tracing` must always match the iitm version that `@azure/monitor-opentelemetry` uses internally. Since `@azure/monitor-opentelemetry@1.16.0` depends on `@opentelemetry/instrumentation@^0.208.0` which requires `import-in-the-middle@^2.0.0`, the direct dep is now pinned to `^2.0.0`.

  Changed:
  - `import-in-the-middle`: `^3.0.0` → `^2.0.0` (align with `@azure/monitor-opentelemetry@1.16.0`'s internal iitm version)
  - `tracesPerSecond: 0` comment updated to clarify intent

## 0.4.15

### Patch Changes

- 8e43808: Migrate zod dependency from v3 to v4 (catalog version ^4.3.6)

## 0.4.14

### Patch Changes

- 37cb5e9: Upgrade OpenTelemetry dependencies

## 0.4.13

### Patch Changes

- e0a3767: Upgrade dependencies

## 0.4.12

### Patch Changes

- 2d3d8fb: Update tsconfig base

## 0.4.11

### Patch Changes

- b327972: Switch package manager from Yarn to pnpm in documentation.

## 0.4.10

### Patch Changes

- 824fa3f: Set the version of `@azure/monitor-opentelemetry` to a fixed version (`1.13.1`) to avoid issues with changes introduced in version `1.14.x`.

  When `@azure/monitor-opentelemetry` was updated to version `1.14.x`, it introduced breaking changes that affected our tracing implementation.
  During runtime, we encountered errors related to the `AzureMonitorMetricExporter`, which led to failures in exporting telemetry data to Azure Monitor.

  The error message observed was:

  ```
  @azure+monitor-opentelemetry@1.14.2/node_modules/@azure/monitor-opentelemetry/src/metrics/standardMetrics.ts:11
  import { AzureMonitorMetricExporter } from "@azure/monitor-opentelemetry-exporter";
           ^

  SyntaxError: The requested module '@azure/monitor-opentelemetry-exporter' does not provide an export named 'AzureMonitorMetricExporter'
  ```

## 0.4.9

### Patch Changes

- fb9caa2: Update dependencies

## 0.4.8

### Patch Changes

- bdc22a5: Add compatibility with old `moduleResolution` systems

  > [!NOTE]: When a consumer with `moduleResolution: node` tries to import `@pagopa/azure-tracing`, TypeScript fails to find the exported subpath.
  > Now, the subpaths are properly exported in the `package.json` file, and, for old systems (like `node`), this packages works as well thanks to the
  > `typesVersions` entry.
  >
  > Even though this change guarantees compatibility with old systems, it is recommended to use a more recent `moduleResolution` system, like `bundler`.
  > Reference: https://www.typescriptlang.org/docs/handbook/modules/theory.html#module-resolution-is-host-defined.

- bdc22a5: Fix exports in the package.json to make sure the types are properly exported

## 0.4.7

### Patch Changes

- ddd0073: Update OpenTelemetry dependencies

  The version previously used of `@azure/monitor-opentelemetry` contained a bug that did not export a variable causing a runtime error.
  To locally fix it, it was necessary to patch the package, but now the issue has been fixed in the latest version, so we can remove the patch and update the dependency.
  You can find more details about the issue [here](https://github.com/Azure/azure-sdk-for-js/issues/35466).

## 0.4.6

### Patch Changes

- 25f7786: Replace `@tsconfig/node20` with `@tsconfig/node22`

## 0.4.5

### Patch Changes

- ce98aa8: Bump dependencies to fix a peerDependency warning

## 0.4.4

### Patch Changes

- 14c4e2b: Bump dependencies version
- 5b31f4f: Upgrade to latest version of `@pagopa/eslint-config` package

## 0.4.3

### Patch Changes

- b0331cd: Add support for CJS

  With this release, the `@pagopa/azure-tracing` package now supports CommonJS (CJS) module format, allowing it to be used in environments that do not support ES modules.

## 0.4.2

### Patch Changes

- 4316a40: Add the `repository` block in the `package.json` in order to verify provenance attestation

## 0.4.1

### Patch Changes

- ea6e987: Improve README to clarify functions usage

## 0.4.0

### Minor Changes

- 6ff8b02: Enhance support for legacy Azure Function (v3) to ensure the requests are properly correlated.

  ## Usage

  For legacy Azure Functions, you can use the wrap the Azure Function within the `withOtelContextFunctionV3` to make sure the requests are properly correlated.

  ```typescript
  import { AzureFunction, Context as FunctionContext } from "@azure/functions"; // "@azure/functions": "^3"
  import createAzureFunctionHandler from "@pagopa/express-azure-functions/dist/src/createAzureFunctionsHandler.js";

  import { withOtelContextFunctionV3 } from "@pagopa/azure-tracing/azure-functions/v3"; // "@pagopa/azure-tracing": "^0.4"

  export const expressToAzureFunction =
    (app: Express): AzureFunction =>
    (context: FunctionContext): void => {
      app.set("context", context);
      withOtelContextFunctionV3(context)(createAzureFunctionHandler(app)); // wrap the function execution in the OpenTelemetry context
    };
  ```

### Patch Changes

- 6ff8b02: Upgrade dependencies

## 0.3.3

### Patch Changes

- 1667bf1: Upgrade dependencies

## 0.3.2

### Patch Changes

- ef10785: Upgrade OpenTelemetry dependencies

  Fixes the issue https://github.com/microsoft/ApplicationInsights-node.js/issues/1423

## 0.3.1

### Patch Changes

- b3254c7: Rename `APPINSIGHTS_CONNECTION_STRING` to `APPLICATIONINSIGHTS_CONNECTION_STRING`

## 0.3.0

### Minor Changes

- 66efe11: Create `@pagopa/azure-tracing` package

  ## Features
  - Instrument an Azure Function (ECMAScript version) with OpenTelemetry and Azure Monitor.
    To enable tracing, add the `NODE_OPTIONS = "--import @pagopa/azure-tracing"` environment variable.
  - Log custom events using the `emitCustomEvent` function.
  - Use the `registerAzureFunctionHooks` function to ensure Azure correlates telemetry from dependencies.
  - Manual initialization of Azure Monitor using the `initAzureMonitor` function.
    This function allows to pass a custom list of instrumentation.
