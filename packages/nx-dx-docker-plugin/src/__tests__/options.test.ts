/** Verifies Nx-compatible plugin options preserve DX Docker conventions. */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { parseDockerReleasePluginOptions } from "../options.ts";

const workspaceRoots: string[] = [];

const createWorkspaceRoot = async (nxJson: object = {}) => {
  const workspaceRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "nx-docker-options-"),
  );
  workspaceRoots.push(workspaceRoot);
  await fs.writeFile(
    path.join(workspaceRoot, "package.json"),
    '{"name":"@pagopa/dx"}',
  );
  await fs.writeFile(
    path.join(workspaceRoot, "nx.json"),
    JSON.stringify(nxJson),
  );
  return workspaceRoot;
};

afterEach(async () => {
  await Promise.all(
    workspaceRoots
      .splice(0)
      .map((workspaceRoot) =>
        fs.rm(workspaceRoot, { force: true, recursive: true }),
      ),
  );
});

describe("parseDockerReleasePluginOptions", () => {
  it("accepts Nx build target settings and extracts the configured platform", async () => {
    const workspaceRoot = await createWorkspaceRoot();

    const options = parseDockerReleasePluginOptions(
      {
        buildTarget: {
          args: ["--platform linux/amd64"],
          metadata: { tags: ["type=sha"] },
          name: "docker:build",
        },
        runTarget: "docker:run",
      },
      workspaceRoot,
    );

    expect(options.platform).toBe("linux/amd64");
    expect(options.buildTargetName).toBe("docker:build");
  });

  it.each(["myregistry.azurecr.io", "myregistry-abc123.azurecr.io"])(
    "uses the ACR login server %s from nx.json as the registry",
    async (registryUrl) => {
      const workspaceRoot = await createWorkspaceRoot({
        release: { docker: { registryUrl } },
      });

      const options = parseDockerReleasePluginOptions({}, workspaceRoot);

      expect(options.registry).toBe(registryUrl);
    },
  );

  it.each([
    "https://myregistry.azurecr.io",
    "myregistry.azurecr.io/team",
    "MyRegistry.azurecr.io",
  ])("rejects %s as an ACR registryUrl", async (registryUrl) => {
    const workspaceRoot = await createWorkspaceRoot({
      release: { docker: { registryUrl } },
    });

    expect(() => parseDockerReleasePluginOptions({}, workspaceRoot)).toThrow(
      /Invalid release\.docker\.registryUrl/,
    );
  });

  it("keeps a non-ACR registryUrl with a namespace path", async () => {
    const workspaceRoot = await createWorkspaceRoot({
      release: { docker: { registryUrl: "registry.example.com/team" } },
    });

    const options = parseDockerReleasePluginOptions({}, workspaceRoot);

    expect(options.registry).toBe("registry.example.com/team");
  });
});
