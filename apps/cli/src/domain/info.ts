import { join } from "node:path";

import { Dependencies } from "./dependencies.js";
import { PackageManager } from "./package-json.js";

export type InfoResult = {
  packageManager: PackageManager;
};

const detectFromLockFile = async (
  dependencies: Dependencies,
  repositoryRoot: string,
): Promise<PackageManager | undefined> => {
  const { repositoryReader } = dependencies;
  const pnpmResult = await repositoryReader.fileExists(
    join(repositoryRoot, "pnpm-lock.yaml"),
  );
  if (pnpmResult.isOk() && pnpmResult.value) return "pnpm";
  const yarnResult = await repositoryReader.fileExists(
    join(repositoryRoot, "yarn.lock"),
  );
  if (yarnResult.isOk() && yarnResult.value) return "yarn";
  const npmResult = await repositoryReader.fileExists(
    join(repositoryRoot, "package-lock.json"),
  );
  if (npmResult.isOk() && npmResult.value) return "npm";
  return undefined;
};

const detectPackageManager = async (
  dependencies: Dependencies,
  repositoryRoot: string,
): Promise<PackageManager> =>
  (await detectFromLockFile(dependencies, repositoryRoot)) ?? "npm";

export type GetInfo = () => Promise<InfoResult>;

export const getInfo =
  (dependencies: Dependencies): GetInfo =>
  async (): Promise<InfoResult> => {
    // Get repository root, fallback to current working directory if not in a repository
    const repositoryRoot = await dependencies.repositoryReader
      .findRepositoryRoot()
      .unwrapOr(process.cwd());

    return {
      packageManager: await detectPackageManager(dependencies, repositoryRoot),
    };
  };
