import { createTreeWithEmptyWorkspace } from "@nx/devkit/testing";
import assert from "node:assert/strict";
import { ChildProcess } from "node:child_process";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";

import { opexDashboardGenerator } from "../opex-dashboard.js";

const { mockExecFile } = vi.hoisted(() => ({
  mockExecFile:
    vi.fn<
      (
        file: string,
        args: readonly string[],
        options: { cwd: string },
        callback: (error: Error | null, stdout: string, stderr: string) => void,
      ) => ChildProcess
    >(),
}));

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  execFile: mockExecFile,
}));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const backendLines = (indent: string, key = "dashboard.tfstate"): string[] => [
  `${indent}backend:`,
  `${indent}  container_name: "tfstate"`,
  `${indent}  key: "${key}"`,
  `${indent}  resource_group_name: "terraform-state-rg"`,
  `${indent}  storage_account_name: "tfstate"`,
];

const flatConfigContent = [
  "name: my-api",
  "oa3_spec: ./openapi.yaml",
  "terraform:",
  "  prefix: io",
  '  env_short: "p"',
  ...backendLines("  "),
  "",
].join("\n");

const getCliLayout = (
  content: string,
): { environments: string[]; mode: "flat" | "multi" | "none" } => {
  const parsed: unknown = parse(content);
  if (!isRecord(parsed)) {
    throw new Error("Config must be a mapping");
  }
  const terraform = parsed.terraform;
  if (terraform === undefined) {
    return { environments: [], mode: "none" };
  }
  if (!isRecord(terraform)) {
    throw new Error("terraform must be a mapping");
  }
  const environmentsConfig = terraform.environments;
  if (environmentsConfig !== undefined) {
    if (!isRecord(environmentsConfig)) {
      throw new Error("terraform.environments must be a mapping");
    }
    const entries = Object.entries(environmentsConfig);
    for (const [environment, value] of entries) {
      if (!["dev", "prod", "uat"].includes(environment)) {
        throw new Error(`Unrecognized environment key: ${environment}`);
      }
      if (value === null || value === undefined) {
        throw new Error(
          `Invalid terraform.environments.${environment}: expected object`,
        );
      }
    }
    return {
      environments: entries.map(([environment]) => environment),
      mode: "multi",
    };
  }
  if (
    typeof terraform.prefix !== "string" ||
    typeof terraform.env_short !== "string"
  ) {
    throw new Error("Flat terraform requires prefix and env_short");
  }
  return { environments: [], mode: "flat" };
};

const writeCliOutput = async (args: readonly string[], cwd: string) => {
  const rawConfigPath = args[args.indexOf("-c") + 1];
  const rawOutputPath = args[args.indexOf("--package") + 1];
  assert.ok(rawConfigPath !== undefined);
  assert.ok(rawOutputPath !== undefined);
  const configPath = path.resolve(cwd, rawConfigPath);
  const outputPath = path.resolve(cwd, rawOutputPath);

  const content = await readFile(configPath, "utf-8");
  const layout = getCliLayout(content);

  await mkdir(outputPath, { recursive: true });
  await writeFile(path.join(outputPath, "main.tf"), "terraform {}\n");
  await writeFile(
    path.join(outputPath, "variables.tf"),
    'variable "prefix" {}\n',
  );
  await writeFile(
    path.join(outputPath, "opex.tf"),
    'resource "azurerm_portal_dashboard" "this" {}\n',
  );

  if (layout.mode === "multi") {
    for (const environment of layout.environments) {
      const envDirectory = path.join(outputPath, "env", environment);
      await mkdir(envDirectory, { recursive: true });
      await writeFile(
        path.join(envDirectory, "backend.tfvars"),
        `key = "${environment}.tfstate"\n`,
      );
      await writeFile(
        path.join(envDirectory, "terraform.tfvars"),
        `prefix = "io"\nenv_short = "${environment.at(0)}"\n`,
      );
    }
    return;
  }

  if (layout.mode === "flat") {
    await writeFile(
      path.join(outputPath, "backend.tfvars"),
      'key = "dashboard.tfstate"\n',
    );
    await writeFile(
      path.join(outputPath, "terraform.tfvars"),
      'prefix = "io"\nenv_short = "p"\n',
    );
  }
};

const realRoots: string[] = [];

const createRealRootTree = async () => {
  const root = await mkdtemp(path.join(tmpdir(), "nx-dx-opex-test-"));
  realRoots.push(root);
  const tree = createTreeWithEmptyWorkspace();
  Object.defineProperty(tree, "root", {
    configurable: true,
    value: root,
    writable: true,
  });
  return { root, tree };
};

const createOutsideRoot = async () => {
  const root = await mkdtemp(path.join(tmpdir(), "nx-dx-opex-outside-"));
  realRoots.push(root);
  return root;
};

const writeRealFile = async (
  root: string,
  relativePath: string,
  content: string,
): Promise<void> => {
  const fullPath = path.join(root, relativePath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, content);
};

beforeEach(() => {
  mockExecFile.mockReset();
  mockExecFile.mockImplementation((_file, args, options, callback) => {
    void (async () => {
      try {
        await writeCliOutput(args, options.cwd);
        callback(null, "", "");
      } catch (error) {
        callback(
          error instanceof Error ? error : new Error(String(error)),
          "",
          "",
        );
      }
    })();
    return new ChildProcess();
  });
});

afterEach(async () => {
  await Promise.all(
    realRoots
      .splice(0)
      .map((root) => rm(root, { force: true, recursive: true })),
  );
});

describe("opexDashboardGenerator", () => {
  it("generates an infra/opex Terraform project from a flat dashboard config", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const configPath = ".opex/my-api/prod/config.yaml";
    tree.write(configPath, flatConfigContent);

    await opexDashboardGenerator(tree);

    const projectRoot = "infra/opex/my-api/prod";
    for (const file of [
      "main.tf",
      "variables.tf",
      "opex.tf",
      "backend.tfvars",
      "terraform.tfvars",
      "project.json",
    ]) {
      expect(tree.exists(`${projectRoot}/${file}`)).toBe(true);
    }

    const projectJson = tree.read(`${projectRoot}/project.json`, "utf-8");
    assert.ok(projectJson !== null);
    expect(JSON.parse(projectJson)).toEqual({
      metadata: { generatedBy: "@pagopa/nx-dx" },
      name: "opex-my-api-prod",
      targets: {
        init: {
          options: {
            args: ["-backend-config=backend.tfvars"],
          },
        },
      },
    });

    const opexTf = tree.read(`${projectRoot}/opex.tf`, "utf-8");
    assert.ok(opexTf !== null);
    expect(opexTf).toContain('resource "azurerm_portal_dashboard" "this" {}');
    expect(opexTf).toContain(configPath);

    const [call] = mockExecFile.mock.calls;
    assert.ok(call !== undefined);
    expect(call[1]).toEqual(
      expect.arrayContaining([
        "generate",
        "-t",
        "azure-dashboard",
        "-c",
        "--package",
      ]),
    );
    expect(call[2]).toMatchObject({ cwd: tree.root });
  });
});

describe("opexDashboardGenerator ownership", () => {
  it("generates one project per configured environment for a multi-environment config", async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write(
      ".opex/payments/config.yaml",
      [
        "name: payments",
        "oa3_spec: ./openapi.yaml",
        "terraform:",
        "  environments:",
        "    dev:",
        "      prefix: io",
        '      env_short: "d"',
        ...backendLines("      ", "dev.tfstate"),
        "    prod:",
        "      prefix: io",
        '      env_short: "p"',
        ...backendLines("      ", "prod.tfstate"),
        "",
      ].join("\n"),
    );

    await opexDashboardGenerator(tree);

    for (const environment of ["dev", "prod"]) {
      const projectRoot = `infra/opex/payments/${environment}`;
      for (const file of [
        "main.tf",
        "variables.tf",
        "opex.tf",
        "backend.tfvars",
        "terraform.tfvars",
        "project.json",
      ]) {
        expect(tree.exists(`${projectRoot}/${file}`)).toBe(true);
      }
      const backend = tree.read(`${projectRoot}/backend.tfvars`, "utf-8");
      assert.ok(backend !== null);
      expect(backend).toContain(`${environment}.tfstate`);

      const projectJson = tree.read(`${projectRoot}/project.json`, "utf-8");
      assert.ok(projectJson !== null);
      expect(JSON.parse(projectJson)).toMatchObject({
        metadata: { generatedBy: "@pagopa/nx-dx" },
        name: `opex-payments-${environment}`,
      });
    }
    expect(tree.exists("infra/opex/payments/uat")).toBe(false);
  });

  it("removes generated files that are no longer backed by a config", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const configPath = ".opex/my-api/prod/config.yaml";
    tree.write(configPath, flatConfigContent);
    await opexDashboardGenerator(tree);

    const projectRoot = "infra/opex/my-api/prod";
    tree.write(`${projectRoot}/.terraform.lock.hcl`, "# lock file\n");
    tree.write(`${projectRoot}/custom.tf`, 'resource "custom" "this" {}\n');
    tree.delete(configPath);

    await opexDashboardGenerator(tree);

    for (const file of [
      "main.tf",
      "variables.tf",
      "opex.tf",
      "backend.tfvars",
      "terraform.tfvars",
      "project.json",
    ]) {
      expect(tree.exists(`${projectRoot}/${file}`)).toBe(false);
    }
    expect(tree.exists(`${projectRoot}/.terraform.lock.hcl`)).toBe(true);
    expect(tree.exists(`${projectRoot}/custom.tf`)).toBe(true);
  });

  it("reports the original config path when the CLI fails", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const configPath = ".opex/broken/prod/config.yaml";
    tree.write(
      configPath,
      [
        "name: broken",
        "oa3_spec: ./missing.yaml",
        "terraform:",
        "  prefix: io",
        '  env_short: "p"',
        ...backendLines("  "),
        "",
      ].join("\n"),
    );
    mockExecFile.mockImplementation((_file, _args, _options, callback) => {
      callback(new Error("exit code 1"), "", "spec not found");
      return new ChildProcess();
    });

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(
      `${configPath}: spec not found`,
    );
  });

  it("does not rewrite unchanged generated files on a second run", async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write(".opex/my-api/prod/config.yaml", flatConfigContent);
    await opexDashboardGenerator(tree);

    const writeSpy = vi.spyOn(tree, "write");
    await opexDashboardGenerator(tree);

    expect(writeSpy).not.toHaveBeenCalled();
  });

  it("refuses to overwrite a hand-written HCL file and preserves it", async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write(".opex/my-api/prod/config.yaml", flatConfigContent);
    const handWritten = "# hand-written main.tf\n";
    tree.write("infra/opex/my-api/prod/main.tf", handWritten);

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(
      /Refusing to overwrite infra\/opex\/my-api\/prod\/main\.tf/,
    );
    expect(tree.read("infra/opex/my-api/prod/main.tf", "utf-8")).toBe(
      handWritten,
    );
    expect(tree.exists("infra/opex/my-api/prod/project.json")).toBe(false);
  });

  it("refuses to overwrite a customized project.json and preserves it", async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write(".opex/my-api/prod/config.yaml", flatConfigContent);
    const projectPath = "infra/opex/my-api/prod/project.json";
    const customized = [
      "{",
      '  "name": "opex-my-api-prod",',
      '  "custom": true',
      "}",
      "",
    ].join("\n");
    tree.write(projectPath, customized);

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(
      /Refusing to overwrite infra\/opex\/my-api\/prod\/project\.json/,
    );
    expect(tree.read(projectPath, "utf-8")).toBe(customized);
    expect(tree.exists("infra/opex/my-api/prod/main.tf")).toBe(false);
  });

  it("overwrites HCL files previously generated by the sync generator", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const configPath = ".opex/my-api/prod/config.yaml";
    tree.write(configPath, flatConfigContent);
    const generatedPath = "infra/opex/my-api/prod/main.tf";
    tree.write(
      generatedPath,
      [
        `# Generated by @pagopa/nx-dx from ${configPath}.`,
        "# Do not edit manually; run `pnpm nx sync` after changing the config.",
        "",
        "terraform {}\n",
      ].join("\n"),
    );

    await opexDashboardGenerator(tree);

    const mainTf = tree.read(generatedPath, "utf-8");
    assert.ok(mainTf !== null);
    expect(mainTf).toContain(
      `# Generated by @pagopa/nx-dx from ${configPath}.`,
    );
    expect(mainTf).not.toContain("Source SHA256");
    expect(mainTf).toContain("terraform {}\n");
  });
});

describe("opexDashboardGenerator project.json ownership", () => {
  it("overwrites a project.json generated from an older template", async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write(".opex/my-api/prod/config.yaml", flatConfigContent);
    const projectPath = "infra/opex/my-api/prod/project.json";
    tree.write(
      projectPath,
      `${JSON.stringify(
        {
          metadata: { generatedBy: "@pagopa/nx-dx" },
          name: "opex-my-api-prod",
          targets: { init: { options: { args: ["-old-flag"] } } },
        },
        null,
        2,
      )}\n`,
    );

    await opexDashboardGenerator(tree);

    const projectJson = tree.read(projectPath, "utf-8");
    assert.ok(projectJson !== null);
    expect(JSON.parse(projectJson)).toEqual({
      metadata: { generatedBy: "@pagopa/nx-dx" },
      name: "opex-my-api-prod",
      targets: {
        init: {
          options: {
            args: ["-backend-config=backend.tfvars"],
          },
        },
      },
    });
  });

  it("removes stale project.json files generated by the sync generator", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const stalePath = "infra/opex/old/prod/project.json";
    tree.write(
      stalePath,
      `${JSON.stringify(
        {
          metadata: { generatedBy: "@pagopa/nx-dx" },
          name: "opex-old-prod",
          targets: {},
        },
        null,
        2,
      )}\n`,
    );

    await opexDashboardGenerator(tree);

    expect(tree.exists(stalePath)).toBe(false);
  });

  it("preserves stale project.json files without the generated marker", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const manualPath = "infra/opex/old/prod/project.json";
    const manual = `${JSON.stringify({ name: "manual", targets: {} })}\n`;
    tree.write(manualPath, manual);

    await opexDashboardGenerator(tree);

    expect(tree.read(manualPath, "utf-8")).toBe(manual);
  });
});

describe("opexDashboardGenerator validation", () => {
  it.each([
    [
      "invalid YAML",
      ".opex/my-api/prod/config.yaml",
      "name: [unclosed\n",
      /Invalid YAML/,
    ],
    [
      "a YAML list",
      ".opex/my-api/prod/config.yaml",
      "- name: my-api\n",
      /must contain a YAML mapping/,
    ],
    [
      "no active environment",
      ".opex/my-api/config.yaml",
      "terraform:\n  environments: {}\n",
      /at least one environment/,
    ],
    [
      "an explicit null environment",
      ".opex/my-api/config.yaml",
      "terraform:\n  environments:\n    prod:\n",
      /omit the key/,
    ],
    [
      "a non-mapping environment entry",
      ".opex/my-api/config.yaml",
      "terraform:\n  environments:\n    prod: invalid\n",
      /must be a mapping; omit the key/,
    ],
    [
      "an unsupported multi-environment key",
      ".opex/my-api/config.yaml",
      "terraform:\n  environments:\n    staging:\n      prefix: io\n      env_short: s\n",
      /unsupported environment "staging"/,
    ],
    [
      "an environment key with path traversal",
      ".opex/my-api/config.yaml",
      'terraform:\n  environments:\n    "../escape":\n      prefix: io\n      env_short: e\n',
      /unsupported environment "\.\.\/escape"/,
    ],
    [
      "an unsupported flat environment",
      ".opex/my-api/staging/config.yaml",
      "terraform:\n  prefix: io\n  env_short: s\n",
      /unsupported environment "staging"/,
    ],
    [
      "a flat config without a terraform section",
      ".opex/my-api/prod/config.yaml",
      "name: my-api\noa3_spec: ./openapi.yaml\n",
      /flat layouts require a terraform section/,
    ],
    [
      "a missing environment directory",
      ".opex/prod/config.yaml",
      "terraform:\n  prefix: io\n  env_short: p\n",
      /expected a dashboard directory and an environment directory/,
    ],
  ])(
    "rejects a config with %s before running the CLI",
    async (_label, configPath, content, message) => {
      const tree = createTreeWithEmptyWorkspace();
      tree.write(configPath, content);

      await expect(opexDashboardGenerator(tree)).rejects.toThrow(message);
      expect(mockExecFile).not.toHaveBeenCalled();
    },
  );

  it("rejects configs that generate the same project directory", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const flatConfig = [
      "name: duplicate",
      "oa3_spec: ./openapi.yaml",
      "terraform:",
      "  prefix: io",
      '  env_short: "p"',
      ...backendLines("  "),
      "",
    ].join("\n");
    const multiConfig = [
      "name: duplicate",
      "oa3_spec: ./openapi.yaml",
      "terraform:",
      "  environments:",
      "    prod:",
      "      prefix: io",
      '      env_short: "p"',
      ...backendLines("      "),
      "",
    ].join("\n");
    tree.write(".opex/a/prod/config.yaml", flatConfig);
    tree.write(".opex/a/config.yaml", multiConfig);

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(/same file/);
    expect(tree.exists("infra/opex/a/prod/main.tf")).toBe(false);
  });

  it("rejects configs that generate the same Nx project name", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const config = [
      "name: duplicate",
      "oa3_spec: ./openapi.yaml",
      "terraform:",
      "  prefix: io",
      '  env_short: "p"',
      ...backendLines("  "),
      "",
    ].join("\n");
    tree.write(".opex/a_b/prod/config.yaml", config);
    tree.write(".opex/a-b/prod/config.yaml", config);

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(/same project/);
  });

  it("rejects config paths containing control characters", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const configPath = ".opex/my-api/prod\n/config.yaml";
    tree.write(configPath, flatConfigContent);

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(
      /control characters/,
    );
    expect(mockExecFile).not.toHaveBeenCalled();
  });
});

describe("opexDashboardGenerator path and backend validation", () => {
  it.each([
    [
      "a reserved environment segment in a flat dashboard path",
      ".opex/dev/prod/config.yaml",
      [
        "terraform:",
        "  prefix: io",
        '  env_short: "p"',
        ...backendLines("  "),
        "",
      ].join("\n"),
      /must not contain reserved environment segment "dev"/,
    ],
    [
      "a reserved environment segment in a multi-environment dashboard path",
      ".opex/dev/config.yaml",
      [
        "terraform:",
        "  environments:",
        "    prod:",
        "      prefix: io",
        '      env_short: "p"',
        ...backendLines("      "),
        "",
      ].join("\n"),
      /must not contain reserved environment segment "dev"/,
    ],
    [
      "a flat config without a backend",
      ".opex/my-api/prod/config.yaml",
      "terraform:\n  prefix: io\n  env_short: p\n",
      /terraform\.backend is required/,
    ],
    [
      "a flat config with an incomplete backend",
      ".opex/my-api/prod/config.yaml",
      [
        "terraform:",
        "  prefix: io",
        '  env_short: "p"',
        "  backend:",
        "    resource_group_name: rg",
        '    storage_account_name: ""',
        "    container_name: tfstate",
        "    key: dashboard.tfstate",
        "",
      ].join("\n"),
      /terraform\.backend must define non-empty values for storage_account_name/,
    ],
    [
      "a multi-environment config with an environment missing a backend",
      ".opex/my-api/config.yaml",
      [
        "terraform:",
        "  environments:",
        "    dev:",
        "      prefix: io",
        '      env_short: "d"',
        "    prod:",
        "      prefix: io",
        '      env_short: "p"',
        ...backendLines("      "),
        "",
      ].join("\n"),
      /terraform\.environments\.dev\.backend is required/,
    ],
    [
      "a multi-environment config with an environment with an incomplete backend",
      ".opex/my-api/config.yaml",
      [
        "terraform:",
        "  environments:",
        "    prod:",
        "      prefix: io",
        '      env_short: "p"',
        "      backend:",
        "        container_name: tfstate",
        "        key: ''",
        "        resource_group_name: rg",
        "        storage_account_name: sa",
        "",
      ].join("\n"),
      /terraform\.environments\.prod\.backend must define non-empty values for key/,
    ],
  ])(
    "rejects a config with %s before running the CLI",
    async (_label, configPath, content, message) => {
      const tree = createTreeWithEmptyWorkspace();
      tree.write(configPath, content);

      await expect(opexDashboardGenerator(tree)).rejects.toThrow(message);
      expect(mockExecFile).not.toHaveBeenCalled();
    },
  );

  it.each(["modules", "_modules", "tests", "_tests", "examples", "example"])(
    "rejects dashboard paths containing the reserved segment %s before running the CLI",
    async (segment) => {
      const tree = createTreeWithEmptyWorkspace();
      tree.write(
        `.opex/team/${segment}/config.yaml`,
        [
          "terraform:",
          "  environments:",
          "    prod:",
          "      prefix: io",
          '      env_short: "p"',
          ...backendLines("      "),
          "",
        ].join("\n"),
      );

      await expect(opexDashboardGenerator(tree)).rejects.toThrow(
        new RegExp(`must not contain reserved segment "${segment}"`),
      );
      expect(mockExecFile).not.toHaveBeenCalled();
    },
  );

  it.each(["modules", "_modules", "tests", "_tests", "examples", "example"])(
    "rejects flat dashboard paths containing the reserved segment %s before running the CLI",
    async (segment) => {
      const tree = createTreeWithEmptyWorkspace();
      tree.write(`.opex/${segment}/prod/config.yaml`, flatConfigContent);

      await expect(opexDashboardGenerator(tree)).rejects.toThrow(
        new RegExp(`must not contain reserved segment "${segment}"`),
      );
      expect(mockExecFile).not.toHaveBeenCalled();
    },
  );

  it("allows dashboard path segments that only contain reserved words", async () => {
    const tree = createTreeWithEmptyWorkspace();
    const projectRoot = "infra/opex/modules-api/examples-dashboard/prod";
    tree.write(
      ".opex/modules-api/examples-dashboard/prod/config.yaml",
      flatConfigContent,
    );

    await opexDashboardGenerator(tree);

    expect(tree.exists(`${projectRoot}/main.tf`)).toBe(true);
    expect(tree.exists(`${projectRoot}/project.json`)).toBe(true);
  });
});

describe("opexDashboardGenerator filesystem safety", () => {
  it("ignores symlinked dashboard directories under .opex", async () => {
    const { root, tree } = await createRealRootTree();
    const outside = await createOutsideRoot();
    await writeRealFile(outside, "prod/config.yaml", flatConfigContent);
    await mkdir(path.join(root, ".opex"), { recursive: true });
    await symlink(outside, path.join(root, ".opex", "linked"));

    await opexDashboardGenerator(tree);

    expect(mockExecFile).not.toHaveBeenCalled();
    expect(tree.exists("infra/opex/linked/prod/main.tf")).toBe(false);
  });

  it("skips symlinked directories during stale file cleanup", async () => {
    const { root, tree } = await createRealRootTree();
    const outside = await createOutsideRoot();
    const generatedHcl = [
      "# Generated by @pagopa/nx-dx from .opex/old/prod/config.yaml.",
      "terraform {}",
      "",
    ].join("\n");
    await writeRealFile(outside, "main.tf", generatedHcl);
    await mkdir(path.join(root, "infra", "opex"), { recursive: true });
    await symlink(outside, path.join(root, "infra", "opex", "linked"));

    await opexDashboardGenerator(tree);

    expect(tree.exists("infra/opex/linked/main.tf")).toBe(true);
    await expect(
      readFile(path.join(outside, "main.tf"), "utf-8"),
    ).resolves.toBe(generatedHcl);
  });

  it("refuses to write generated files through a symlinked directory", async () => {
    const { root, tree } = await createRealRootTree();
    const outside = await createOutsideRoot();
    await writeRealFile(
      root,
      ".opex/my-api/prod/config.yaml",
      flatConfigContent,
    );
    await mkdir(path.join(root, "infra", "opex"), { recursive: true });
    await symlink(outside, path.join(root, "infra", "opex", "my-api"));

    await expect(opexDashboardGenerator(tree)).rejects.toThrow(/symbolic link/);
    await expect(
      readFile(path.join(outside, "prod", "main.tf")),
    ).rejects.toThrow();
  });

  it("generates files with the real opex-dashboard CLI and schema", async () => {
    const { root, tree } = await createRealRootTree();
    const opexDashboardRoot = path.dirname(
      createRequire(import.meta.url).resolve(
        "@pagopa/opex-dashboard/package.json",
      ),
    );
    const fixtureConfig = await readFile(
      path.join(opexDashboardRoot, "examples/azure_dashboard_flat_config.yaml"),
      "utf-8",
    );
    await writeRealFile(root, ".opex/my-api/prod/config.yaml", fixtureConfig);
    await cp(
      path.join(opexDashboardRoot, "test/data"),
      path.join(root, "test/data"),
      { recursive: true },
    );

    const actualChildProcess =
      await vi.importActual<typeof import("node:child_process")>(
        "node:child_process",
      );
    mockExecFile.mockImplementation((file, args, options, callback) => {
      actualChildProcess.execFile(
        file,
        [...args],
        { cwd: options.cwd, encoding: "utf8" },
        (error, stdout, stderr) => {
          callback(error, stdout, stderr);
        },
      );
      return new ChildProcess();
    });

    await opexDashboardGenerator(tree);

    const projectRoot = "infra/opex/my-api/prod";
    for (const file of [
      "main.tf",
      "variables.tf",
      "opex.tf",
      "backend.tfvars",
      "terraform.tfvars",
      "project.json",
    ]) {
      expect(tree.exists(`${projectRoot}/${file}`)).toBe(true);
    }
    const backend = tree.read(`${projectRoot}/backend.tfvars`, "utf-8");
    expect(backend).toContain("opex-dashboards.tfstate");
  });
});
