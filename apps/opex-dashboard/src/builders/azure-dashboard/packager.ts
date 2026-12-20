/**
 * Terraform package creation utilities.
 */

import { mkdir, writeFile } from "fs/promises";
import * as path from "path";

import type { TerraformConfig } from "../../core/config/config.schema.js";

import { FileError } from "../../core/errors/index.js";
import {
  generateBackendTfvars,
  generateMainTf,
  generateTerraformTfvars,
  generateVariablesTf,
} from "./terraform-assets.js";

/**
 * Generate Terraform assets (main.tf, variables.tf) in output directory.
 */
export async function generateTerraformAssets(
  outputPath: string,
  terraformConfig?: TerraformConfig,
): Promise<void> {
  try {
    const files = renderTerraformAssets(terraformConfig);
    await Promise.all(
      [...files.entries()].map(async ([relativePath, content]) => {
        const targetPath = path.join(outputPath, relativePath);
        await mkdir(path.dirname(targetPath), { recursive: true });
        await writeFile(targetPath, content, "utf-8");
      }),
    );
  } catch (error) {
    throw new FileError(
      `Failed to generate Terraform assets in ${outputPath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

/**
 * Render Terraform assets (main.tf, variables.tf, and tfvars) in memory.
 */
export function renderTerraformAssets(
  terraformConfig?: TerraformConfig,
): Map<string, string> {
  const files = new Map<string, string>([
    ["main.tf", generateMainTf()],
    ["variables.tf", generateVariablesTf()],
  ]);

  if (terraformConfig && "prefix" in terraformConfig) {
    files.set("backend.tfvars", generateBackendTfvars(terraformConfig.backend));
    files.set(
      "terraform.tfvars",
      generateTerraformTfvars({
        backend: terraformConfig.backend,
        env_short: terraformConfig.env_short,
        prefix: terraformConfig.prefix,
      }),
    );
  } else if (terraformConfig && "environments" in terraformConfig) {
    for (const [env, envConfig] of Object.entries(
      terraformConfig.environments,
    )) {
      if (!envConfig) {
        continue;
      }
      files.set(
        `env/${env}/backend.tfvars`,
        generateBackendTfvars(envConfig.backend),
      );
      files.set(
        `env/${env}/terraform.tfvars`,
        generateTerraformTfvars(envConfig),
      );
    }
  }

  return files;
}
