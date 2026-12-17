// Resolves Docker plugin conventions from workspace metadata. Consumers do
// not configure target names, registry defaults, labels, or repository names:
// DX owns those decisions and keeps project-level overrides only where a
// Dockerfile genuinely differs (for example context, path, or platform).
import { readJsonFile } from "@nx/devkit";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { z } from "zod/v4";

const workspacePackageSchema = z.object({
  name: z.string().min(1),
});

const nxConfigurationSchema = z.object({
  defaultBase: z.string().min(1).optional(),
  release: z
    .object({
      docker: z
        .object({
          registryUrl: z.string().min(1).optional(),
        })
        .optional(),
    })
    .optional(),
});

const pluginOptionsSchema = z
  .object({
    buildTarget: z
      .union([
        z.string().min(1),
        z
          .object({
            args: z.array(z.string()).optional(),
            name: z.string().min(1).optional(),
          })
          .passthrough(),
      ])
      .optional(),
    imageAuthors: z.string().min(1).optional(),
    imageNamePrefix: z.string().min(1).optional(),
    imageUrl: z.string().url().optional(),
    runTarget: z.unknown().optional(),
  })
  .strict();

export interface DockerPluginOptions {
  readonly buildTargetName: "docker:build";
  readonly defaultBranch: string;
  readonly imageAuthors: string;
  readonly imageNamePrefix: string;
  readonly imageUrl: string;
  readonly platform: string;
  readonly pushTargetName: "docker:push";
  readonly registry: string;
}

interface RepositoryMetadata {
  readonly imageNamePrefix: string;
  readonly imageUrl: string;
}

// ACR login server, optionally with the DNS hash Azure appends to the
// registry name (e.g. myregistry-abc123.azurecr.io).
const acrLoginServerPattern = /^[a-z0-9]+(-[a-z0-9]+)?\.azurecr\.io$/;

/**
 * Validates ACR registries only: other registries may legitimately include a
 * namespace path in `registryUrl`, while an ACR value doubles as the host the
 * plugin logs in to and must be the exact login server.
 */
const getRegistry = (registryUrl: string | undefined): string => {
  const registry = registryUrl ?? "ghcr.io";
  if (
    registry.toLowerCase().includes("azurecr.io") &&
    !acrLoginServerPattern.test(registry)
  ) {
    throw new Error(
      `Invalid release.docker.registryUrl '${registry}' in nx.json: use the registry's exact lowercase loginServer, such as myregistry.azurecr.io, without scheme or path.`,
    );
  }
  return registry;
};

const githubRemotePattern =
  /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/]+)\/(.+?)(?:\.git)?$/;

const toRepositoryMetadata = (
  owner: string,
  repository: string,
): RepositoryMetadata => ({
  imageNamePrefix: `${owner}/${repository}`.toLowerCase(),
  imageUrl: `https://github.com/${owner}/${repository}`,
});

const deriveFromGitOrigin = (
  workspaceRoot: string,
): RepositoryMetadata | undefined => {
  try {
    const remoteUrl = execFileSync("git", ["remote", "get-url", "origin"], {
      cwd: workspaceRoot,
      encoding: "utf8",
    }).trim();
    const match = githubRemotePattern.exec(remoteUrl);
    return match ? toRepositoryMetadata(match[1], match[2]) : undefined;
  } catch {
    return undefined;
  }
};

const deriveFromWorkspacePackage = (
  workspaceRoot: string,
): RepositoryMetadata => {
  const parseResult = workspacePackageSchema.safeParse(
    readJsonFile<Record<string, unknown>>(join(workspaceRoot, "package.json")),
  );
  if (!parseResult.success) {
    throw new Error(
      "Unable to infer Docker repository metadata: root package.json must have a name.",
    );
  }

  const [scope, scopedName] = parseResult.data.name.split("/");
  const owner = scopedName ? scope.replace(/^@/, "") : "pagopa";
  const repository = scopedName ?? scope;
  return toRepositoryMetadata(owner, repository);
};

const getPlatform = (
  buildTarget: z.infer<typeof pluginOptionsSchema>["buildTarget"],
): string => {
  if (typeof buildTarget === "string") {
    return "linux/amd64,linux/arm64";
  }

  const platformArgument = buildTarget?.args?.find((argument) =>
    argument.startsWith("--platform "),
  );
  return (
    platformArgument?.slice("--platform ".length) ?? "linux/amd64,linux/arm64"
  );
};

export const parseDockerReleasePluginOptions = (
  options: unknown,
  workspaceRoot: string,
): DockerPluginOptions => {
  const optionsResult = pluginOptionsSchema.safeParse(options ?? {});
  if (!optionsResult.success) {
    throw new Error(
      "Invalid @pagopa/nx-docker options: only imageAuthors, imageNamePrefix, and imageUrl may be overridden.",
    );
  }

  const nxResult = nxConfigurationSchema.safeParse(
    readJsonFile<Record<string, unknown>>(join(workspaceRoot, "nx.json")),
  );
  if (!nxResult.success) {
    throw new Error("Unable to infer Docker conventions from nx.json.");
  }

  const repository =
    optionsResult.data.imageNamePrefix && optionsResult.data.imageUrl
      ? {
          imageNamePrefix: optionsResult.data.imageNamePrefix,
          imageUrl: optionsResult.data.imageUrl,
        }
      : (() => {
          const inferred =
            deriveFromGitOrigin(workspaceRoot) ??
            deriveFromWorkspacePackage(workspaceRoot);
          return {
            imageNamePrefix:
              optionsResult.data.imageNamePrefix ?? inferred.imageNamePrefix,
            imageUrl: optionsResult.data.imageUrl ?? inferred.imageUrl,
          };
        })();

  return {
    buildTargetName: "docker:build",
    defaultBranch: nxResult.data.defaultBase ?? "main",
    imageAuthors: optionsResult.data.imageAuthors ?? "PagoPA",
    ...repository,
    platform: getPlatform(optionsResult.data.buildTarget),
    pushTargetName: "docker:push",
    registry: getRegistry(nxResult.data.release?.docker?.registryUrl),
  };
};
