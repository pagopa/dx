/**
 * High-level helper to render an Azure dashboard Terraform package in memory.
 */

import * as path from "path";

import type { BackendConfig, Config } from "./core/config/config.schema.js";

import { renderTerraformAssets } from "./builders/azure-dashboard/packager.js";
import {
  cleanupTempFile,
  downloadSpec,
} from "./cli/helpers/spec-downloader.js";
import { createBuilder } from "./core/builder-factory.js";
import { ConfigError } from "./core/errors/index.js";
import { OA3Resolver } from "./core/resolver/index.js";

const REQUIRED_BACKEND_FIELDS: readonly (keyof BackendConfig)[] = [
  "container_name",
  "key",
  "resource_group_name",
  "storage_account_name",
];

export interface RenderAzureDashboardPackageOptions {
  /** Base directory used to resolve relative `oa3_spec` paths. */
  readonly baseDir?: string;
  /** Require complete backend settings for flat or multi-environment configs. */
  readonly requireBackend?: boolean;
}

/**
 * Render an Azure dashboard Terraform package in memory from a validated config.
 */
export async function renderAzureDashboardPackage(
  config: Config,
  {
    baseDir = process.cwd(),
    requireBackend = false,
  }: RenderAzureDashboardPackageOptions = {},
): Promise<Map<string, string>> {
  const { terraform } = config;

  if (requireBackend) {
    if (!terraform) {
      throw new ConfigError("terraform configuration is required.");
    }
    if ("environments" in terraform) {
      const configuredEnvironments = Object.entries(
        terraform.environments,
      ).filter(([, envConfig]) => envConfig !== undefined);
      if (configuredEnvironments.length === 0) {
        throw new ConfigError(
          "terraform.environments must configure at least one environment.",
        );
      }
      for (const [env, envConfig] of configuredEnvironments) {
        assertCompleteBackend(
          `terraform.environments.${env}.backend`,
          envConfig?.backend,
        );
      }
    } else {
      assertCompleteBackend("terraform.backend", terraform.backend);
    }
  }

  const isHttp = config.oa3_spec.startsWith("http");
  const tempFile = isHttp ? await downloadSpec(config.oa3_spec) : undefined;
  try {
    const specPath = tempFile ?? path.resolve(baseDir, config.oa3_spec);
    const resolver = new OA3Resolver(specPath);
    const builder = await createBuilder("azure-dashboard", {
      action_groups_ids: config.action_groups,
      availability_threshold: config.availability_threshold,
      data_source_id: config.data_source,
      evaluation_frequency: config.evaluation_frequency,
      evaluation_time_window: config.evaluation_time_window,
      event_occurrences: config.event_occurrences,
      location: config.location,
      name: config.name,
      queries: config.queries || config.overrides?.queries,
      resolver,
      resource_group: config.resource_group,
      resource_type: config.resource_type,
      resources: [config.data_source],
      response_time_threshold: config.response_time_threshold,
      terraform,
      timespan: config.timespan,
    });

    return new Map<string, string>([
      ["opex.tf", builder.produce(config.overrides || {})],
      ...renderTerraformAssets(terraform),
    ]);
  } finally {
    if (tempFile) {
      await cleanupTempFile(tempFile);
    }
  }
}

function assertCompleteBackend(
  backendPath: string,
  backend?: BackendConfig,
): void {
  if (!backend) {
    throw new ConfigError(
      `${backendPath} is required and must define ${REQUIRED_BACKEND_FIELDS.join(", ")}.`,
    );
  }
  const emptyFields = REQUIRED_BACKEND_FIELDS.filter(
    (field) => backend[field].trim().length === 0,
  );
  if (emptyFields.length > 0) {
    throw new ConfigError(
      `${backendPath} must define non-empty values for ${emptyFields.join(", ")}.`,
    );
  }
}
