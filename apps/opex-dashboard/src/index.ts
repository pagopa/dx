/**
 * Main package entry point.
 * Exports public API for programmatic usage.
 */

export { AzDashboardRawBuilder } from "./builders/azure-dashboard-raw/index.js";
export { AzDashboardBuilder } from "./builders/azure-dashboard/index.js";
export { renderTerraformAssets } from "./builders/azure-dashboard/packager.js";
export { Builder, type TemplateFn } from "./builders/base.js";
export { type BuilderType, createBuilder } from "./core/builder-factory.js";
export {
  type BackendConfig,
  type Config,
  ConfigSchema,
  loadConfig,
  parseConfigContent,
  type TerraformConfig,
} from "./core/config/index.js";
export * from "./core/errors/index.js";
export { OA3Resolver } from "./core/resolver/index.js";
export {
  renderAzureDashboardPackage,
  type RenderAzureDashboardPackageOptions,
} from "./render-package.js";
