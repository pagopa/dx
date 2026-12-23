// Nx plugin implementing RFC-DX-076's Docker target inference. This plugin
// owns the build, push, run, and release-publish targets:
//
// - the `docker:build`/`docker:push` targets for every project with a
//   Dockerfile, to reach feature parity with `docker/metadata-action`
//   (full OCI labels, multi-tag strategy, provenance/reproducibility flags —
//   see docker-targets.ts for the rationale on why this plugin owns the
//   whole target instead of layering on top of `@nx/docker`'s own).
import {
  type CreateNodesContextV2,
  createNodesFromFiles,
  type CreateNodesV2,
  readJsonFile,
  type TargetConfiguration,
} from "@nx/devkit";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod/v4";

import { getBuildLayoutOverrides } from "./docker-build-layout.ts";
import {
  getImageName,
  getProjectDisplayName,
  getProjectSlug,
} from "./docker-image.ts";
import {
  buildDockerBuildTarget,
  buildDockerPushTarget,
} from "./docker-targets.ts";
import {
  type DockerPluginOptions,
  parseDockerReleasePluginOptions,
} from "./options.ts";

const dockerfileGlob = "**/Dockerfile";

// A registryUrl is a Docker registry host (hostname or IPv4, optional `:port`),
// optionally followed by lowercase namespace path components such as
// `ghcr.io/pagopa`. No scheme, trailing slash or whitespace: they would yield
// an invalid image name such as `https://host/my-app`. Docker reads the first
// segment as a registry only when it contains a dot or a port, or is
// `localhost`; otherwise `myregistry` silently becomes a Docker Hub namespace.
const hostLabel = "[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?";
const registryHost = `(?:localhost|${hostLabel}(?:\\.${hostLabel})+)(?::[0-9]+)?|${hostLabel}:[0-9]+`;
const pathComponent = "[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*";
const registryUrlPattern = new RegExp(
  `^(?:${registryHost})(?:/${pathComponent})*$`,
);

// Docker repository paths: lowercase components separated by single slashes.
const repositoryNameSchema = z
  .string()
  .regex(new RegExp(`^${pathComponent}(?:/${pathComponent})*$`));

const registryUrlSchema = z
  .string()
  .regex(
    registryUrlPattern,
    "must be a registry host[:port] without scheme, optionally followed by a namespace path",
  );

interface DockerReleaseConfiguration {
  readonly registryUrl?: string;
  readonly repositoryName?: string;
}

interface ProjectJson {
  readonly metadata?: {
    readonly docker?: {
      readonly repositoryName?: string;
    };
  };
  readonly release?: {
    readonly docker?: DockerReleaseConfiguration;
  };
}

interface ProjectPackageJson {
  readonly name?: string;
  readonly nx?: {
    readonly docker?: {
      readonly contextPath?: string;
      readonly dockerfilePath?: string;
      readonly repositoryName?: string;
    };
    readonly release?: {
      readonly docker?: DockerReleaseConfiguration;
    };
  };
  readonly release?: {
    readonly docker?: DockerReleaseConfiguration;
  };
}

const getProjectJson = (
  workspaceRoot: string,
  projectRoot: string,
): null | ProjectJson => {
  const projectJsonPath = join(workspaceRoot, projectRoot, "project.json");
  return existsSync(projectJsonPath)
    ? readJsonFile<ProjectJson>(projectJsonPath)
    : null;
};

const getPackageReleaseRepositoryName = (
  packageJson: ProjectPackageJson,
): string | undefined =>
  packageJson.nx?.release?.docker?.repositoryName ??
  packageJson.release?.docker?.repositoryName;

const readRepositoryName = (
  workspaceRoot: string,
  projectRoot: string,
  { buildImage }: { readonly buildImage: boolean },
): unknown => {
  const packageJsonPath = join(workspaceRoot, projectRoot, "package.json");
  const packageJson = existsSync(packageJsonPath)
    ? readJsonFile<ProjectPackageJson>(packageJsonPath)
    : undefined;
  const projectJson = getProjectJson(workspaceRoot, projectRoot);
  return (
    (buildImage ? packageJson?.nx?.docker?.repositoryName : undefined) ??
    projectJson?.release?.docker?.repositoryName ??
    (packageJson === undefined
      ? projectJson?.metadata?.docker?.repositoryName
      : getPackageReleaseRepositoryName(packageJson))
  );
};

/**
 * Resolves a project's Docker `repositoryName`. Precedence, first match wins:
 * 1. package.json `nx.docker.repositoryName` (only for `docker:build`/
 *    `docker:push`, when `buildImage` is true)
 * 2. project.json `release.docker.repositoryName` (Nx Release standard)
 * 3. package.json `nx.release.docker.repositoryName`, then top-level
 *    `release.docker.repositoryName`
 * 4. project.json `metadata.docker.repositoryName`, kept for backward
 *    compatibility and read only when there is no package.json
 */
const getRepositoryNameOverride = (
  workspaceRoot: string,
  projectRoot: string,
  options: { readonly buildImage: boolean },
): null | string => {
  const repositoryName = readRepositoryName(
    workspaceRoot,
    projectRoot,
    options,
  );
  if (repositoryName === undefined) {
    return null;
  }
  const parsed = repositoryNameSchema.safeParse(repositoryName);
  if (!parsed.success) {
    throw new Error(
      `Invalid release.docker.repositoryName for project '${projectRoot}': use lowercase path components separated by '/', such as pagopa/dx/my-app.`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
};

/**
 * Project-level `release.docker.registryUrl`, the same setting Nx Release
 * reads. Precedence, first match wins:
 * 1. project.json `release.docker.registryUrl`
 * 2. package.json `nx.release.docker.registryUrl`
 * 3. package.json top-level `release.docker.registryUrl`
 * Returns `undefined` when none is set, so the caller falls back to the
 * workspace `nx.json` value and then `ghcr.io`. Project configuration wins,
 * as in Nx Release, so apps in one repository can use different registries.
 */
const getRegistryUrlOverride = (
  workspaceRoot: string,
  projectRoot: string,
): string | undefined => {
  const packageJsonPath = join(workspaceRoot, projectRoot, "package.json");
  const packageJson = existsSync(packageJsonPath)
    ? readJsonFile<ProjectPackageJson>(packageJsonPath)
    : undefined;
  const registryUrl =
    getProjectJson(workspaceRoot, projectRoot)?.release?.docker?.registryUrl ??
    packageJson?.nx?.release?.docker?.registryUrl ??
    packageJson?.release?.docker?.registryUrl;
  if (registryUrl === undefined) {
    return undefined;
  }
  // JSON may hold any type here; reject values that would otherwise produce a
  // wrong image name (e.g. `123/<repository>` or `https://host/<repository>`).
  const parsed = registryUrlSchema.safeParse(registryUrl);
  if (!parsed.success) {
    throw new Error(
      `Invalid release.docker.registryUrl for project '${projectRoot}': use a registry host[:port] such as myregistry.azurecr.io, without a scheme, not a bare name that Docker treats as a Docker Hub namespace.`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
};

export const createDockerReleaseNodes = (
  projectRoot: string,
  options: DockerPluginOptions,
  context: Pick<CreateNodesContextV2, "workspaceRoot">,
) => {
  const targets: Record<string, TargetConfiguration> = {};
  const buildLayout = getBuildLayoutOverrides(
    context.workspaceRoot,
    projectRoot,
  );

  const projectDisplayName = getProjectDisplayName(
    context.workspaceRoot,
    projectRoot,
  );
  const imageName = getImageName(
    // options.registry is the nx.json release.docker.registryUrl or ghcr.io.
    getRegistryUrlOverride(context.workspaceRoot, projectRoot) ??
      options.registry,
    options.imageNamePrefix,
    projectDisplayName,
    getRepositoryNameOverride(context.workspaceRoot, projectRoot, {
      buildImage: true,
    }) ?? undefined,
  );

  const dockerRunOptions = {
    ...buildLayout,
    defaultBranch: options.defaultBranch,
    imageAuthors: options.imageAuthors,
    imageName,
    imageUrl: options.imageUrl,
    platform: buildLayout.platform ?? options.platform,
    projectDisplayName,
    projectRoot,
  };

  targets[options.buildTargetName] = buildDockerBuildTarget(dockerRunOptions);

  // Always exposed: tags are resolved at task-run time (see docker-run.ts),
  // not here at graph-construction time, so we can't know yet whether
  // there'll be anything CI-computed to publish. docker-run.ts no-ops
  // cleanly when it isn't running in CI.
  targets[options.pushTargetName] = buildDockerPushTarget(
    dockerRunOptions,
    options.buildTargetName,
  );

  targets["docker:run"] = {
    command: `docker run {args} ${getProjectSlug(projectRoot)}`,
    dependsOn: [options.buildTargetName],
    metadata: {
      description: "Run this project's locally built Docker image",
      technologies: ["container-image"],
    },
    options: {
      cwd: projectRoot,
    },
  };

  if (
    getRepositoryNameOverride(context.workspaceRoot, projectRoot, {
      buildImage: false,
    }) !== null
  ) {
    targets["nx-release-publish"] = {
      executor: "@pagopa/nx-docker:release-publish",
      metadata: {
        description:
          "Push this release's version tag plus major/major.minor/latest alias tags (RFC-DX-076 feature parity with docker/metadata-action)",
        technologies: ["container-image"],
      },
      options: {
        ...dockerRunOptions,
      },
    };
  }

  return {
    projects: {
      [projectRoot]: {
        root: projectRoot,
        targets,
      },
    },
  };
};

export const createNodesV2: CreateNodesV2<DockerPluginOptions> = [
  dockerfileGlob,
  async (configFilePaths, options, context) => {
    const parsedOptions = parseDockerReleasePluginOptions(
      options,
      context.workspaceRoot,
    );
    return createNodesFromFiles(
      (configFilePath, _options, nodeContext) =>
        createDockerReleaseNodes(
          dirname(configFilePath),
          parsedOptions,
          nodeContext,
        ),
      configFilePaths,
      options,
      context,
    );
  },
];
