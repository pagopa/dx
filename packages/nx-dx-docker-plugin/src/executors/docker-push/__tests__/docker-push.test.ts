import type { ExecutorContext } from "@nx/devkit";

import { beforeEach, describe, expect, it, vi } from "vitest";

const dockerRunMocks = vi.hoisted(() => ({
  runDockerCommand: vi.fn(),
}));

vi.mock("../../../docker-run.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../../docker-run.ts")>();
  return {
    ...actual,
    runDockerCommand: dockerRunMocks.runDockerCommand,
  };
});

import type { DockerPushExecutorInput } from "../schema.ts";

import executor from "../docker-push.ts";

const baseContext: ExecutorContext = {
  cwd: process.cwd(),
  isVerbose: false,
  nxJsonConfiguration: {},
  projectGraph: {
    dependencies: {},
    nodes: {},
  },
  projectsConfigurations: {
    projects: {},
    version: 2,
  },
  root: "/workspace",
};

const validOptions = {
  defaultBranch: "main",
  dockerfilePath: "apps/my-app/Dockerfile",
  imageAuthors: "PagoPA",
  imageName: "ghcr.io/pagopa/dx/my-app",
  imageUrl: "https://github.com/pagopa/dx",
  projectDisplayName: "my-app",
  projectRoot: "apps/my-app",
} satisfies DockerPushExecutorInput;

describe("docker-push executor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("forwards the metadata file, ACR token and platform default", async () => {
    vi.stubEnv("NPM_CONFIG_USERCONFIG", "/runner/temp/dx-npmrc");
    vi.stubEnv("ACR_ACCESS_TOKEN", "entra-token");
    vi.stubEnv("ARM_TENANT_ID", "tenant-id");
    dockerRunMocks.runDockerCommand.mockReturnValue({ success: true });
    const metadataFile = "/runner/temp/image metadata.json";

    const result = await executor(
      { ...validOptions, metadataFile },
      baseContext,
    );

    expect(result).toEqual({ success: true });
    expect(dockerRunMocks.runDockerCommand).toHaveBeenCalledWith(
      "push",
      {
        ...validOptions,
        contextPath: ".",
        metadataFile,
        platform: "linux/amd64,linux/arm64",
      },
      baseContext.root,
      "/runner/temp/dx-npmrc",
      undefined,
      { accessToken: "entra-token", tenant: "tenant-id" },
    );
  });

  it("fails without calling runDockerCommand when required options are missing", async () => {
    const options = {
      projectRoot: "apps/my-app",
    } satisfies DockerPushExecutorInput;

    const result = await executor(options, baseContext);

    expect(result).toEqual({ success: false });
    expect(dockerRunMocks.runDockerCommand).not.toHaveBeenCalled();
  });
});
