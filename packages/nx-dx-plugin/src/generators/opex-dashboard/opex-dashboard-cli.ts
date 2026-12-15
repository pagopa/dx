import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const resolveOpexDashboardCliPath = (): string => {
  const packageJsonPath =
    require.resolve("@pagopa/opex-dashboard/package.json");
  const packageJson: unknown = require(packageJsonPath);
  if (!isRecord(packageJson) || !isRecord(packageJson.bin)) {
    throw new Error("@pagopa/opex-dashboard does not expose a bin entry.");
  }
  const bin = packageJson.bin["opex-dashboard"];
  if (typeof bin !== "string") {
    throw new Error(
      "@pagopa/opex-dashboard does not expose an opex-dashboard bin.",
    );
  }
  return path.resolve(path.dirname(packageJsonPath), bin);
};

const readDirectoryFiles = async (
  root: string,
): Promise<Map<string, string>> => {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  const files = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    const fullPath = path.join(entry.parentPath, entry.name);
    const relativePath = path
      .relative(root, fullPath)
      .split(path.sep)
      .join("/");
    files.set(relativePath, await readFile(fullPath, "utf-8"));
  }
  return files;
};

interface RunOpexDashboardCliOptions {
  readonly configPath: string;
  readonly cwd: string;
  readonly outputPath: string;
  readonly sourceConfigPath: string;
}

const runOpexDashboardCli = async ({
  configPath,
  cwd,
  outputPath,
  sourceConfigPath,
}: RunOpexDashboardCliOptions): Promise<void> =>
  new Promise((resolve, reject) => {
    const cliPath = resolveOpexDashboardCliPath();
    execFile(
      process.execPath,
      [
        cliPath,
        "generate",
        "-t",
        "azure-dashboard",
        "-c",
        configPath,
        "--package",
        outputPath,
      ],
      { cwd, maxBuffer: 64 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error) {
          const details = stderr.trim() || error.message;
          reject(
            new Error(
              `Failed to generate dashboard from ${sourceConfigPath}: ${details}`,
            ),
          );
          return;
        }
        resolve();
      },
    );
  });

export interface PackageOpexDashboardOptions {
  readonly configContent: string;
  readonly cwd: string;
  readonly sourceConfigPath: string;
}

export const packageOpexDashboard = async ({
  configContent,
  cwd,
  sourceConfigPath,
}: PackageOpexDashboardOptions): Promise<Map<string, string>> => {
  const staging = await mkdtemp(path.join(tmpdir(), "nx-dx-opex-"));
  try {
    const configPath = path.join(staging, "config.yaml");
    const outputPath = path.join(staging, "out");
    await writeFile(configPath, configContent, "utf-8");
    await runOpexDashboardCli({
      configPath,
      cwd,
      outputPath,
      sourceConfigPath,
    });
    return await readDirectoryFiles(outputPath);
  } finally {
    await rm(staging, { force: true, recursive: true });
  }
};
