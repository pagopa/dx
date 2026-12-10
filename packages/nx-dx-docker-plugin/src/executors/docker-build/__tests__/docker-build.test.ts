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

import type { DockerBuildExecutorInput } from "../schema.ts";

import executor from "../docker-build.ts";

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
} satisfies DockerBuildExecutorInput;

describe("docker-build executor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("delegates to runDockerCommand in build mode, applying the platform default", async () => {
    vi.stubEnv("NPM_CONFIG_USERCONFIG", "/runner/temp/dx-npmrc");
    dockerRunMocks.runDockerCommand.mockReturnValue({ success: true });

    const result = await executor(validOptions, baseContext);

    expect(result).toEqual({ success: true });
    expect(dockerRunMocks.runDockerCommand).toHaveBeenCalledWith(
      "build",
      {
        ...validOptions,
        contextPath: ".",
        platform: "linux/amd64,linux/arm64",
      },
      baseContext.root,
      "/runner/temp/dx-npmrc",
    );
  });

  it("fails without calling runDockerCommand when required options are missing", async () => {
    const options = {
      projectRoot: "apps/my-app",
    } satisfies DockerBuildExecutorInput;

    const result = await executor(options, baseContext);

    expect(result).toEqual({ success: false });
    expect(dockerRunMocks.runDockerCommand).not.toHaveBeenCalled();
  });
});
