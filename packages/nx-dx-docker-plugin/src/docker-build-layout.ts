// Resolves workspace-relative Docker build options from project metadata.
import { readJsonFile } from "@nx/devkit";
import { existsSync } from "node:fs";
import { join } from "node:path";

interface DockerBuildOptions {
  readonly contextPath?: string;
  readonly dockerfilePath?: string;
  readonly platform?: string;
  readonly registry?: string;
}

// Registry host with an optional port, e.g. myregistry-abc123.azurecr.io.
const registryHostPattern =
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:[0-9]{1,5})?$/;

interface ProjectJson {
  readonly metadata?: {
    readonly docker?: DockerBuildOptions;
  };
}

interface ProjectPackageJson {
  readonly nx?: {
    readonly docker?: DockerBuildOptions;
  };
}

const getDockerBuildOptions = (
  workspaceRoot: string,
  projectRoot: string,
): DockerBuildOptions | undefined => {
  const packageJsonPath = join(workspaceRoot, projectRoot, "package.json");
  if (existsSync(packageJsonPath)) {
    return readJsonFile<ProjectPackageJson>(packageJsonPath).nx?.docker;
  }

  const projectJsonPath = join(workspaceRoot, projectRoot, "project.json");
  return existsSync(projectJsonPath)
    ? readJsonFile<ProjectJson>(projectJsonPath).metadata?.docker
    : undefined;
};

export const getBuildLayoutOverrides = (
  workspaceRoot: string,
  projectRoot: string,
): {
  readonly contextPath: string;
  readonly dockerfilePath: string;
  readonly platform?: string;
} => {
  const docker = getDockerBuildOptions(workspaceRoot, projectRoot);
  return {
    contextPath: docker?.contextPath ?? ".",
    dockerfilePath: docker?.dockerfilePath ?? `${projectRoot}/Dockerfile`,
    platform: docker?.platform,
  };
};

/**
 * Per-project registry host (`nx.docker.registry` in package.json or
 * `metadata.docker.registry` in project.json). Takes the exact login server,
 * so registries with generated hostnames, such as ACR with a DNS hash, work
 * without deriving the host from a resource name.
 */
export const getRegistryOverride = (
  workspaceRoot: string,
  projectRoot: string,
): string | undefined => {
  const registry = getDockerBuildOptions(workspaceRoot, projectRoot)?.registry;
  if (registry === undefined) {
    return undefined;
  }
  if (!registryHostPattern.test(registry)) {
    throw new Error(
      `Invalid Docker registry '${registry}' for project '${projectRoot}': use a lowercase registry host such as myregistry.azurecr.io, without scheme or path.`,
    );
  }
  return registry;
};
