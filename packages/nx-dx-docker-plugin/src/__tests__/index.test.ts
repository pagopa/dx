import { readJsonFile } from "@nx/devkit";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fileSystemMocks = vi.hoisted(() => ({
  existsSync: vi.fn(),
}));

vi.mock("node:fs", () => ({
  existsSync: fileSystemMocks.existsSync,
}));

vi.mock("@nx/devkit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@nx/devkit")>()),
  readJsonFile: vi.fn(),
}));

import type { DockerPluginOptions } from "../options.ts";

import { getBuildLayoutOverrides } from "../docker-build-layout.ts";
import { buildDockerPushTarget } from "../docker-targets.ts";
import { createDockerReleaseNodes } from "../index.ts";

describe("getBuildLayoutOverrides", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fileSystemMocks.existsSync.mockReturnValue(true);
  });

  it("reads the Docker platform override from the project package", () => {
    vi.mocked(readJsonFile).mockReturnValue({
      nx: {
        docker: {
          contextPath: "apps/my-app",
          dockerfilePath: "apps/my-app/docker/Dockerfile.release",
          platform: "linux/amd64",
        },
      },
    });

    expect(getBuildLayoutOverrides("/workspace", "apps/my-app")).toEqual({
      contextPath: "apps/my-app",
      dockerfilePath: "apps/my-app/docker/Dockerfile.release",
      platform: "linux/amd64",
    });
  });

  it("leaves platform undefined when the project uses the plugin default", () => {
    vi.mocked(readJsonFile).mockReturnValue({ nx: {} });

    expect(getBuildLayoutOverrides("/workspace", "apps/my-app")).toEqual({
      contextPath: ".",
      dockerfilePath: "apps/my-app/Dockerfile",
      platform: undefined,
    });
  });

  it("reads Docker layout overrides from project metadata without package.json", () => {
    fileSystemMocks.existsSync
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    vi.mocked(readJsonFile).mockReturnValue({
      metadata: {
        docker: {
          contextPath: "containers/runner",
          platform: "linux/amd64",
        },
      },
    });

    expect(getBuildLayoutOverrides("/workspace", "containers/runner")).toEqual({
      contextPath: "containers/runner",
      dockerfilePath: "containers/runner/Dockerfile",
      platform: "linux/amd64",
    });
  });
});

describe("buildDockerPushTarget", () => {
  it("preserves project context, Dockerfile, and platform overrides", () => {
    const options = {
      contextPath: "apps/my-app",
      defaultBranch: "main",
      dockerfilePath: "apps/my-app/docker/Dockerfile.release",
      imageAuthors: "PagoPA",
      imageName: "ghcr.io/pagopa/dx/my-app",
      imageUrl: "https://github.com/pagopa/dx",
      platform: "linux/amd64",
      projectDisplayName: "my-app",
      projectRoot: "apps/my-app",
    };

    const target = buildDockerPushTarget(options, "docker:build");

    expect(target.options).toEqual(options);
  });
});

const registryOptions: DockerPluginOptions = {
  buildTargetName: "docker:build",
  defaultBranch: "main",
  imageAuthors: "PagoPA",
  imageNamePrefix: "pagopa/dx",
  imageUrl: "https://github.com/pagopa/dx",
  platform: "linux/amd64",
  pushTargetName: "docker:push",
  registry: "ghcr.io",
};

const mockProjectFiles = (files: Readonly<Record<string, object>>) => {
  fileSystemMocks.existsSync.mockImplementation((path) =>
    Object.hasOwn(files, String(path)),
  );
  vi.mocked(readJsonFile).mockImplementation((path) => files[path]);
};

const imageNames = (projectRoot: string) => {
  const targets = createDockerReleaseNodes(projectRoot, registryOptions, {
    workspaceRoot: "/workspace",
  }).projects[projectRoot].targets;
  return ["docker:push", "nx-release-publish"].map(
    (target) => targets?.[target]?.options.imageName,
  );
};

describe("createDockerReleaseNodes", () => {
  it("infers docker:run without the Nx Docker release technology", () => {
    vi.mocked(readJsonFile).mockReturnValue({});

    const options: DockerPluginOptions = {
      buildTargetName: "docker:build",
      defaultBranch: "main",
      imageAuthors: "PagoPA",
      imageNamePrefix: "pagopa/dx",
      imageUrl: "https://github.com/pagopa/dx",
      platform: "linux/amd64",
      pushTargetName: "docker:push",
      registry: "ghcr.io",
    };

    const nodes = createDockerReleaseNodes("apps/my-app", options, {
      workspaceRoot: "/workspace",
    });

    expect(
      nodes.projects["apps/my-app"].targets?.["docker:build"]?.metadata,
    ).toMatchObject({ technologies: ["container-image"] });

    expect(
      nodes.projects["apps/my-app"].targets?.["docker:push"]?.metadata,
    ).toMatchObject({ technologies: ["container-image"] });

    expect(nodes.projects["apps/my-app"].targets?.["docker:run"]).toMatchObject(
      {
        command: "docker run {args} apps-my-app",
        dependsOn: ["docker:build"],
        metadata: {
          technologies: ["container-image"],
        },
      },
    );
  });

  describe("registry", () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("falls back to the workspace registry when the project sets none", () => {
      mockProjectFiles({
        "/workspace/apps/public-app/package.json": {
          name: "public-app",
          nx: { release: { docker: { repositoryName: "pagopa/public-app" } } },
        },
      });

      expect(imageNames("apps/public-app")).toEqual([
        "ghcr.io/pagopa/public-app",
        "ghcr.io/pagopa/public-app",
      ]);
    });

    it("lets two apps in one repository publish to different registries", () => {
      mockProjectFiles({
        "/workspace/apps/private-app/package.json": {
          name: "private-app",
          nx: {
            release: {
              docker: {
                registryUrl: "myregistry-abc123.azurecr.io",
                repositoryName: "private-app",
              },
            },
          },
        },
        "/workspace/apps/public-app/package.json": {
          name: "public-app",
          nx: { release: { docker: { repositoryName: "pagopa/public-app" } } },
        },
      });

      expect(imageNames("apps/private-app")).toEqual([
        "myregistry-abc123.azurecr.io/private-app",
        "myregistry-abc123.azurecr.io/private-app",
      ]);
      expect(imageNames("apps/public-app")).toEqual([
        "ghcr.io/pagopa/public-app",
        "ghcr.io/pagopa/public-app",
      ]);
    });

    it.each([
      123,
      "",
      "myregistry",
      "https://myregistry.azurecr.io",
      "http://localhost:5000",
      "registry.example.com/",
      "registry.example.com:port",
    ])("rejects %j as a project registryUrl", (registryUrl) => {
      mockProjectFiles({
        "/workspace/apps/my-app/package.json": {
          nx: { release: { docker: { registryUrl } } },
        },
      });

      expect(() => imageNames("apps/my-app")).toThrow(
        /Invalid release\.docker\.registryUrl for project 'apps\/my-app'/,
      );
    });

    it.each([
      "localhost:5000",
      "registry.example.com:5000",
      "myregistry-abc123.azurecr.io",
      "registry.example.com/team",
    ])("accepts %s as a project registryUrl", (registryUrl) => {
      mockProjectFiles({
        "/workspace/apps/my-app/package.json": {
          nx: {
            release: { docker: { registryUrl, repositoryName: "my-app" } },
          },
        },
      });

      expect(imageNames("apps/my-app")[0]).toBe(`${registryUrl}/my-app`);
    });

    it("reads the project registry from project.json release.docker", () => {
      mockProjectFiles({
        "/workspace/containers/runner/project.json": {
          metadata: { docker: { repositoryName: "pagopa/runner" } },
          release: { docker: { registryUrl: "myregistry.azurecr.io" } },
        },
      });

      expect(imageNames("containers/runner")).toEqual([
        "myregistry.azurecr.io/pagopa/runner",
        "myregistry.azurecr.io/pagopa/runner",
      ]);
    });
  });
});

describe("createDockerReleaseNodes repositoryName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads repositoryName from project.json release.docker", () => {
    mockProjectFiles({
      "/workspace/containers/runner/project.json": {
        release: {
          docker: {
            registryUrl: "myregistry.azurecr.io",
            repositoryName: "pagopa/dx/runner",
          },
        },
      },
    });

    expect(imageNames("containers/runner")).toEqual([
      "myregistry.azurecr.io/pagopa/dx/runner",
      "myregistry.azurecr.io/pagopa/dx/runner",
    ]);
  });

  it("prefers project.json release.docker over metadata.docker", () => {
    mockProjectFiles({
      "/workspace/containers/runner/project.json": {
        metadata: { docker: { repositoryName: "pagopa/legacy" } },
        release: { docker: { repositoryName: "pagopa/dx/runner" } },
      },
    });

    expect(imageNames("containers/runner")).toEqual([
      "ghcr.io/pagopa/dx/runner",
      "ghcr.io/pagopa/dx/runner",
    ]);
  });

  it.each([123, "", "Pagopa/Runner", "/pagopa/runner", "pagopa/runner/"])(
    "rejects %j as a project repositoryName",
    (repositoryName) => {
      mockProjectFiles({
        "/workspace/containers/runner/project.json": {
          release: { docker: { repositoryName } },
        },
      });

      expect(() => imageNames("containers/runner")).toThrow(
        /Invalid release\.docker\.repositoryName for project 'containers\/runner'/,
      );
    },
  );
});
