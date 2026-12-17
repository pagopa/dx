// Shared implementation for the `docker:build`/`docker:push` Nx executors
// (see executors/docker-build, executors/docker-push — both are thin
// wrappers around `runDockerCommand` below). Executed at task-RUN time —
// deliberately never at Nx project-graph construction time: the project
// graph (and any target `options` a plugin's `createNodesV2` bakes in) is
// cached keyed off file hashes, not `GITHUB_*` env vars, so computing
// tags/labels/timestamps in the plugin itself would freeze a possibly-stale
// set into that cache. Running this fresh on every executor invocation
// instead matches how `docker/metadata-action` recomputes tags as a
// discrete CI step on every run (see dx/actions/docker-build-push).
import { execFileSync, spawnSync } from "node:child_process";
import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod/v4";

import {
  acrAccessTokenVariable,
  type AcrCredentials,
  getAcrLoginServer,
  loginToAcr,
  logoutFromAcr,
} from "./acr-login.ts";
import {
  computeImageTags,
  computeReleaseTags,
  getProjectSlug,
} from "./docker-image.ts";
import {
  summarizeDockerFailure,
  summarizeDockerPush,
} from "./github-summary.ts";

const nonEmptyString = z.string().min(1);

export const dockerRunOptionsSchema = z.object({
  contextPath: nonEmptyString.default("."),
  defaultBranch: nonEmptyString,
  dockerfilePath: nonEmptyString,
  imageAuthors: nonEmptyString,
  imageName: nonEmptyString,
  imageUrl: nonEmptyString,
  platform: nonEmptyString.default("linux/amd64,linux/arm64"),
  projectDisplayName: nonEmptyString,
  projectRoot: nonEmptyString,
});

export type DockerRunOptions = z.infer<typeof dockerRunOptionsSchema>;

const getCommitSha = (): string => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return process.env.GITHUB_SHA ?? "unknown";
  }
};

const getAnnotationLevels = (platform: string): string =>
  platform.split(",").filter(Boolean).length > 1
    ? "index,manifest"
    : "manifest";

const getPushArgs = (
  platform: string,
  labels: Readonly<Record<string, string>>,
  metadataFile?: string,
): readonly string[] => {
  const args = ["--push"];
  if (metadataFile !== undefined) {
    args.push("--metadata-file", metadataFile);
  }
  // The registry exporter supports index and manifest annotations; a
  // single-platform export has no index.
  const annotationLevels = getAnnotationLevels(platform);
  for (const [key, value] of Object.entries(labels)) {
    args.push(
      "--annotation",
      `${annotationLevels}:org.opencontainers.image.${key}=${value}`,
    );
  }
  return args;
};

/**
 * Runs Buildx and returns its exit code. Pushes to ACR are wrapped in a
 * Docker login and logout; a failed login returns 1 without building.
 */
const runBuildx = async (
  dockerArgs: readonly string[],
  workspaceRoot: string,
  acrLoginServer: string | undefined,
  acrCredentials: AcrCredentials,
): Promise<number> => {
  if (acrLoginServer) {
    try {
      await loginToAcr(acrLoginServer, acrCredentials);
    } catch (error) {
      console.error(
        "[@pagopa/nx-docker] Azure Container Registry login failed:",
        error,
      );
      return 1;
    }
  }

  // spawnSync reports failures in its result instead of throwing, so the
  // logout below always runs after a successful login.
  const result = spawnSync("docker", dockerArgs, {
    cwd: workspaceRoot,
    // The ACR token is only needed for the login above; keep it out of the
    // Buildx environment, where `--build-arg NAME` could read it.
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          ([name]) => name !== acrAccessTokenVariable,
        ),
      ),
      DOCKER_BUILDKIT: "1",
      SOURCE_DATE_EPOCH: "0",
    },
    stdio: "inherit",
  });
  if (acrLoginServer) {
    logoutFromAcr(acrLoginServer);
  }
  return result.status ?? 1;
};

/**
 * Runs `docker build`/`docker buildx build --push` with full OCI labels and
 * a multi-tag strategy (RFC-DX-076 feature parity with
 * `docker/metadata-action`). Shared by the `docker:build` and `docker:push`
 * executors, which differ only in whether they add the local untagged
 * alias tag (`build`) or `--push`/annotations (`push`).
 *
 * `workspaceRoot` (the executor's `context.root`, not `process.cwd()`) is
 * used as the docker build's `cwd`, so the workspace-relative `contextPath`
 * and `dockerfilePath` always resolve correctly, regardless of the directory
 * an operator happens to invoke `nx` from. Generated targets default to a
 * monorepo-root context (`.`) and `{projectRoot}/Dockerfile`, per
 * RFC-DX-076's Option 4; projects can override either path independently.
 */
export const runDockerCommand = async (
  mode: "build" | "push",
  options: DockerRunOptions & { readonly metadataFile?: string },
  workspaceRoot: string,
  npmConfigUserconfig?: string,
  releaseVersion?: string,
  acrCredentials: AcrCredentials = {},
): Promise<{ readonly success: boolean }> => {
  const {
    contextPath,
    defaultBranch,
    dockerfilePath,
    imageAuthors,
    imageName,
    imageUrl,
    metadataFile,
    platform,
    projectDisplayName,
    projectRoot,
  } = options;

  const tags = releaseVersion
    ? computeReleaseTags(projectDisplayName, releaseVersion)
    : computeImageTags(projectDisplayName, defaultBranch);

  if (releaseVersion && tags.length === 0) {
    console.error(
      `[@pagopa/nx-docker] '${releaseVersion}' is not a Docker-compatible semantic version for ${projectDisplayName}.`,
    );
    return { success: false };
  }

  if (mode === "push" && tags.length === 0) {
    console.log(
      `[@pagopa/nx-docker] No CI tags detected for ${imageName} (not running in a GitHub Actions job) — skipping publish.`,
    );
    return { success: true };
  }

  const publishTags = tags.length > 0 ? tags : ["dev"];
  const labels = {
    authors: imageAuthors,
    created: new Date().toISOString(),
    revision: getCommitSha(),
    source: imageUrl,
    title: projectDisplayName,
    url: imageUrl,
  };

  // A local Docker image store cannot load a multi-platform image. Keep the
  // first configured platform for local builds while preserving the complete
  // platform list for registry pushes.
  const buildPlatform =
    mode === "build" ? platform.split(",")[0].trim() : platform;
  const dockerArgs = [
    "build",
    contextPath,
    "--file",
    dockerfilePath,
    "--platform",
    buildPlatform,
  ];

  if (mode === "build") {
    // Untagged local alias consumed by this plugin's `docker:run` target.
    // Only added for local builds: with
    // `--push`, buildx pushes *every* `--tag`, and an unqualified name
    // resolves to `docker.io/library/...` (Docker Hub) rather than staying
    // local, which fails without Hub credentials/permissions.
    dockerArgs.push("--tag", getProjectSlug(projectRoot));
  }

  for (const tag of publishTags) {
    dockerArgs.push("--tag", `${imageName}:${tag}`);
  }

  for (const [key, value] of Object.entries(labels)) {
    dockerArgs.push("--label", `org.opencontainers.image.${key}=${value}`);
  }

  dockerArgs.push("--provenance=false");

  const npmrcPath = npmConfigUserconfig?.trim();
  if (npmrcPath) {
    const npmrc = await stat(resolve(workspaceRoot, npmrcPath)).catch(
      (error: unknown) => {
        if (
          error instanceof Error &&
          "code" in error &&
          (error.code === "ENOENT" || error.code === "ENOTDIR")
        ) {
          return undefined;
        }
        throw new Error(
          `Could not check the configured npmrc at '${npmrcPath}'.`,
          {
            cause: error,
          },
        );
      },
    );
    // BuildKit reads the file as a secret, so the token never appears on the
    // command line or in an image layer. Dockerfiles opt in by mounting the
    // secret at the npmrc path used for the install.
    if (npmrc?.isFile()) {
      dockerArgs.push("--secret", `id=npmrc,src=${npmrcPath}`);
    } else {
      console.warn(
        `[@pagopa/nx-docker] Configured npmrc path '${npmrcPath}' is missing or not a regular file; omitting the BuildKit npmrc secret.`,
      );
    }
  }

  if (mode === "push") {
    dockerArgs.push(...getPushArgs(platform, labels, metadataFile));
  }

  const exitCode = await runBuildx(
    dockerArgs,
    workspaceRoot,
    mode === "push" ? getAcrLoginServer(imageName) : undefined,
    acrCredentials,
  );
  if (exitCode !== 0) {
    summarizeDockerFailure(projectDisplayName, mode, exitCode);
    return { success: false };
  }

  if (mode === "push") {
    summarizeDockerPush(projectDisplayName, imageName, publishTags);
  }
  return { success: true };
};
