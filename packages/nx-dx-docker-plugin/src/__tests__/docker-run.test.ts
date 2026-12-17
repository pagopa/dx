import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const childProcessMocks = vi.hoisted(() => ({
  execFileSync: vi.fn(),
  spawnSync: vi.fn(),
}));

const fsMocks = vi.hoisted(() => ({
  stat: vi.fn(),
}));

const dockerImageMocks = vi.hoisted(() => ({
  computeImageTags: vi.fn(),
  getProjectSlug: vi.fn(),
}));

const githubSummaryMocks = vi.hoisted(() => ({
  summarizeDockerFailure: vi.fn(),
  summarizeDockerPush: vi.fn(),
}));

vi.mock("node:child_process", () => ({
  execFileSync: childProcessMocks.execFileSync,
  spawnSync: childProcessMocks.spawnSync,
}));

vi.mock("node:fs/promises", () => ({
  stat: fsMocks.stat,
}));

vi.mock("../docker-image.ts", () => ({
  computeImageTags: dockerImageMocks.computeImageTags,
  getProjectSlug: dockerImageMocks.getProjectSlug,
}));

vi.mock("../github-summary.ts", () => ({
  summarizeDockerFailure: githubSummaryMocks.summarizeDockerFailure,
  summarizeDockerPush: githubSummaryMocks.summarizeDockerPush,
}));

import type { AcrCredentials } from "../acr-login.ts";
import type { DockerRunOptions } from "../docker-run.ts";

import { runDockerCommand } from "../docker-run.ts";

const baseOptions: DockerRunOptions = {
  contextPath: ".",
  defaultBranch: "main",
  dockerfilePath: "apps/my-app/Dockerfile",
  imageAuthors: "PagoPA",
  imageName: "ghcr.io/pagopa/dx/my-app",
  imageUrl: "https://github.com/pagopa/dx",
  platform: "linux/amd64,linux/arm64",
  projectDisplayName: "my-app",
  projectRoot: "apps/my-app",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runDockerCommand defaults", () => {
  it("skips publishing in push mode when there are no CI-computed tags", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue([]);

    const result = await runDockerCommand("push", baseOptions, "/workspace");

    expect(result).toEqual({ success: true });
    expect(childProcessMocks.spawnSync).not.toHaveBeenCalled();
  });

  it("builds locally with the untagged alias tag and a dev fallback tag", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue([]);
    dockerImageMocks.getProjectSlug.mockReturnValue("apps-my-app");
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });

    const result = await runDockerCommand("build", baseOptions, "/workspace");

    expect(result).toEqual({ success: true });
    const [command, args, spawnOptions] =
      childProcessMocks.spawnSync.mock.calls[0];
    expect(command).toBe("docker");
    expect(spawnOptions).toMatchObject({ cwd: "/workspace" });
    expect(args).toEqual(
      expect.arrayContaining([
        ".",
        "--file",
        "apps/my-app/Dockerfile",
        "--platform",
        "linux/amd64",
        "--tag",
        "apps-my-app",
        "--tag",
        "ghcr.io/pagopa/dx/my-app:dev",
      ]),
    );
    expect(args).not.toContain("linux/amd64,linux/arm64");
    expect(args).not.toContain("--push");
    expect(githubSummaryMocks.summarizeDockerPush).not.toHaveBeenCalled();
  });
});

describe("runDockerCommand npmrc secret", () => {
  it("forwards the configured npmrc as a BuildKit file secret", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue([]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });
    fsMocks.stat.mockResolvedValue({ isFile: () => true });

    await runDockerCommand(
      "build",
      baseOptions,
      "/workspace",
      "  config/dx-npmrc  ",
    );

    const [, args] = childProcessMocks.spawnSync.mock.calls[0];
    expect(args).toEqual(
      expect.arrayContaining(["--secret", "id=npmrc,src=config/dx-npmrc"]),
    );
    expect(fsMocks.stat).toHaveBeenCalledWith("/workspace/config/dx-npmrc");
    expect(args.join(" ")).not.toContain("test-token");
  });

  it.each(["missing", "a directory"])(
    "warns and omits the npmrc secret when the path is %s",
    async (pathState) => {
      dockerImageMocks.computeImageTags.mockReturnValue([]);
      childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
      childProcessMocks.spawnSync.mockReturnValue({ status: 0 });
      if (pathState === "missing") {
        fsMocks.stat.mockRejectedValue(
          Object.assign(new Error("not found"), { code: "ENOENT" }),
        );
      } else {
        fsMocks.stat.mockResolvedValue({ isFile: () => false });
      }
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      await runDockerCommand("build", baseOptions, "/workspace", ".npmrc");

      const [, args] = childProcessMocks.spawnSync.mock.calls[0];
      expect(args).not.toContain("--secret");
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("omitting the BuildKit npmrc secret"),
      );
      warn.mockRestore();
    },
  );

  it("fails before running Docker when checking the npmrc path is denied", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue([]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    const error = Object.assign(new Error("permission denied"), {
      code: "EACCES",
    });
    fsMocks.stat.mockRejectedValue(error);

    await expect(
      runDockerCommand("build", baseOptions, "/workspace", ".npmrc"),
    ).rejects.toMatchObject({ cause: error });
    expect(childProcessMocks.spawnSync).not.toHaveBeenCalled();
  });

  it.each([undefined, ""])(
    "passes no secret when NPM_CONFIG_USERCONFIG is %j",
    async (value) => {
      dockerImageMocks.computeImageTags.mockReturnValue([]);
      childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
      childProcessMocks.spawnSync.mockReturnValue({ status: 0 });

      await runDockerCommand("build", baseOptions, "/workspace", value);

      const [, args] = childProcessMocks.spawnSync.mock.calls[0];
      expect(args).not.toContain("--secret");
    },
  );
});

describe("runDockerCommand build and push options", () => {
  it("uses context and Dockerfile paths configured for a project", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue([]);
    dockerImageMocks.getProjectSlug.mockReturnValue("apps-my-app");
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });

    await runDockerCommand(
      "build",
      {
        ...baseOptions,
        contextPath: "apps/my-app",
        dockerfilePath: "apps/my-app/docker/Dockerfile.release",
      },
      "/workspace",
    );

    const [, args, spawnOptions] = childProcessMocks.spawnSync.mock.calls[0];
    expect(args).toEqual(
      expect.arrayContaining([
        "apps/my-app",
        "--file",
        "apps/my-app/docker/Dockerfile.release",
      ]),
    );
    expect(spawnOptions).toMatchObject({ cwd: "/workspace" });
  });

  it("pushes every computed tag with index+manifest annotations", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue(["main", "latest"]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });

    const result = await runDockerCommand("push", baseOptions, "/workspace");

    expect(result).toEqual({ success: true });
    const [, args] = childProcessMocks.spawnSync.mock.calls[0];
    expect(args).not.toContain("--metadata-file");
    expect(args).toEqual(
      expect.arrayContaining([
        "--tag",
        "ghcr.io/pagopa/dx/my-app:main",
        "--tag",
        "ghcr.io/pagopa/dx/my-app:latest",
        "--push",
      ]),
    );
    expect(
      args.filter((arg: string) => arg === "--annotation").length,
    ).toBeGreaterThan(0);
    expect(githubSummaryMocks.summarizeDockerPush).toHaveBeenCalledWith(
      "my-app",
      "ghcr.io/pagopa/dx/my-app",
      ["main", "latest"],
    );
  });

  it("passes the metadata file path to the same Buildx invocation that pushes", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue(["latest"]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });
    const metadataFile = "/runner/temp/image metadata.json";

    await runDockerCommand(
      "push",
      { ...baseOptions, metadataFile },
      "/workspace",
    );

    const [, args] = childProcessMocks.spawnSync.mock.calls[0];
    expect(args).toContain("--push");
    const metadataIndex = args.indexOf("--metadata-file");
    expect(args.slice(metadataIndex, metadataIndex + 2)).toEqual([
      "--metadata-file",
      metadataFile,
    ]);
  });

  it("uses manifest annotations for a single-platform push", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue(["latest"]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });

    await runDockerCommand(
      "push",
      { ...baseOptions, platform: "linux/amd64" },
      "/workspace",
    );

    const [, args] = childProcessMocks.spawnSync.mock.calls[0];
    expect(args).toContain("manifest:org.opencontainers.image.title=my-app");
    expect(args).not.toContain(
      "index,manifest:org.opencontainers.image.title=my-app",
    );
  });

  it("reports a failure and returns success: false when docker exits non-zero", async () => {
    dockerImageMocks.computeImageTags.mockReturnValue(["main"]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 1 });

    const result = await runDockerCommand("push", baseOptions, "/workspace");

    expect(result).toEqual({ success: false });
    expect(githubSummaryMocks.summarizeDockerFailure).toHaveBeenCalledWith(
      "my-app",
      "push",
      1,
    );
    expect(githubSummaryMocks.summarizeDockerPush).not.toHaveBeenCalled();
  });
});

describe("runDockerCommand Azure Container Registry login", () => {
  const acrOptions = {
    ...baseOptions,
    imageName: "myregistry-abc123.azurecr.io/team/my-app",
  };
  const credentials = { accessToken: "entra-secret", tenant: "tenant-id" };
  const fetchMock = vi.fn();

  const pushToAcr = (acrCredentials: AcrCredentials = credentials) =>
    runDockerCommand(
      "push",
      acrOptions,
      "/workspace",
      undefined,
      undefined,
      acrCredentials,
    );

  const steps = (): readonly string[] =>
    childProcessMocks.spawnSync.mock.calls.map(
      ([command, args]) => `${command} ${args[0]}`,
    );

  const expectNoSecretsExposed = (logged: readonly unknown[][]) => {
    const exposed = JSON.stringify([
      childProcessMocks.spawnSync.mock.calls.map(([command, args]) => [
        command,
        args,
      ]),
      logged,
    ]);
    expect(exposed).not.toMatch(/entra-secret|acr-secret/);
  };

  beforeEach(() => {
    dockerImageMocks.computeImageTags.mockReturnValue(["sha-abc1234"]);
    childProcessMocks.execFileSync.mockReturnValue("abc1234\n");
    childProcessMocks.spawnSync.mockReturnValue({ status: 0 });
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ refresh_token: "acr-secret" })),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("exchanges the token and logs in before Buildx pushes, then logs out", async () => {
    vi.stubEnv("ACR_ACCESS_TOKEN", "entra-secret");
    const consoleError = vi.spyOn(console, "error");

    const result = await pushToAcr();

    expect(result).toEqual({ success: true });
    expect(steps()).toEqual(["docker login", "docker build", "docker logout"]);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe("https://myregistry-abc123.azurecr.io/oauth2/exchange");
    expect(Object.fromEntries(request.body)).toEqual({
      access_token: "entra-secret",
      grant_type: "access_token",
      service: "myregistry-abc123.azurecr.io",
      tenant: "tenant-id",
    });
    const [, loginArgs, loginOptions] =
      childProcessMocks.spawnSync.mock.calls[0];
    expect(loginArgs).toEqual([
      "login",
      "myregistry-abc123.azurecr.io",
      "--username",
      "00000000-0000-0000-0000-000000000000",
      "--password-stdin",
    ]);
    expect(loginOptions).toMatchObject({ input: "acr-secret" });
    const [, , buildOptions] = childProcessMocks.spawnSync.mock.calls[1];
    expect(buildOptions.env).not.toHaveProperty("ACR_ACCESS_TOKEN");
    expectNoSecretsExposed(consoleError.mock.calls);
  });

  it("omits the tenant from the exchange when none is provided", async () => {
    await pushToAcr({ accessToken: "entra-secret" });

    const [, request] = fetchMock.mock.calls[0];
    expect(request.body.has("tenant")).toBe(false);
  });

  it("does not log in for a non-ACR registry", async () => {
    await runDockerCommand(
      "push",
      baseOptions,
      "/workspace",
      undefined,
      undefined,
      credentials,
    );

    expect(steps()).toEqual(["docker build"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not log in for a local build", async () => {
    dockerImageMocks.getProjectSlug.mockReturnValue("apps-my-app");

    await runDockerCommand(
      "build",
      acrOptions,
      "/workspace",
      undefined,
      undefined,
      credentials,
    );

    expect(steps()).toEqual(["docker build"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails before Buildx with a clear error when the token is missing", async () => {
    const consoleError = vi.spyOn(console, "error");

    const result = await pushToAcr({});

    expect(result).toEqual({ success: false });
    expect(childProcessMocks.spawnSync).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(String(consoleError.mock.calls[0]?.[1])).toContain(
      "ACR_ACCESS_TOKEN is required",
    );
  });

  it("fails before Buildx when the registry rejects the token exchange", async () => {
    const consoleError = vi.spyOn(console, "error");
    fetchMock.mockResolvedValue(new Response("denied", { status: 401 }));

    const result = await pushToAcr();

    expect(result).toEqual({ success: false });
    expect(childProcessMocks.spawnSync).not.toHaveBeenCalled();
    expect(githubSummaryMocks.summarizeDockerFailure).toHaveBeenCalledWith(
      "my-app",
      "push",
      1,
    );
    expectNoSecretsExposed(consoleError.mock.calls);
  });

  it("logs out even when the push fails", async () => {
    childProcessMocks.spawnSync.mockImplementation(
      (_command: string, args: readonly string[]) => ({
        status: args[0] === "build" ? 1 : 0,
      }),
    );

    const result = await pushToAcr();

    expect(result).toEqual({ success: false });
    expect(steps()).toEqual(["docker login", "docker build", "docker logout"]);
  });
});
