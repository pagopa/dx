/**
 * Tests for the `add environment` Commander command flags.
 *
 * Covers the user-facing CLI contract for CES-2134: flag registration,
 * validation, and passing prefilled answers into the environment generator.
 */

import { Command } from "commander";
import { okAsync } from "neverthrow";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import type { AuthorizationService } from "../../../../domain/authorization.js";
import type { GitHubAuthFactory } from "../../../../domain/dependencies.js";
import type { GitHubService } from "../../../../domain/github.js";
import type { Payload as EnvironmentPayload } from "../../../plop/generators/environment/index.js";

const mocks = vi.hoisted(() => ({
  collectDeploymentEnvironmentPayload: vi.fn(),
  getPlopInstance: vi.fn(),
  runDeploymentEnvironmentActions: vi.fn(),
  tf$: vi.fn(async (...args: [TemplateStringsArray, ...unknown[]]) => {
    void args;
    return { stdout: '{"user":{"name":"test@example.com"}}' };
  }),
}));

vi.mock("ora", () => ({
  oraPromise: <T>(promise: Promise<T>) => promise,
}));
vi.mock("../../../plop/index.js", () => ({
  collectDeploymentEnvironmentPayload:
    mocks.collectDeploymentEnvironmentPayload,
  getPlopInstance: mocks.getPlopInstance,
  runDeploymentEnvironmentActions: mocks.runDeploymentEnvironmentActions,
}));
vi.mock("../../../execa/terraform.js", () => ({ tf$: mocks.tf$ }));

import { extractCliSpec } from "../../spec.js";
import {
  getEnvironmentInitialAnswers,
  makeAddCommand,
  parseAddEnvironmentCommandOptions,
} from "../add.js";

const payload: EnvironmentPayload = {
  env: {
    cloudAccounts: [
      {
        csp: "azure",
        defaultLocation: "italynorth",
        displayName: "DEV-FooBar",
        id: "sub-123",
      },
    ],
    name: "dev",
    prefix: "dx",
  },
  github: { owner: "pagopa", repo: "dx" },
  tags: {
    CostCenter: "TS000 - TECNOLOGIA & SERVIZI",
    Owner: "DX Platform",
  },
  workspace: {
    domain: "payments",
  },
};

const silentOutput = {
  writeErr: () => {
    /* silence stderr in tests */
  },
  writeOut: () => {
    /* silence stdout in tests */
  },
};

const makeProgram = () => {
  const requireGitHubAuth: GitHubAuthFactory = () =>
    okAsync({
      authorizationService: mock<AuthorizationService>(),
      gitHubService: mock<GitHubService>(),
    });

  const addCommand = makeAddCommand(requireGitHubAuth, { CI: false });
  addCommand.exitOverride().configureOutput(silentOutput);

  return new Command()
    .exitOverride()
    .addCommand(addCommand)
    .configureOutput(silentOutput);
};

it("registers flags for the agreed add environment inputs", () => {
  const program = makeProgram();
  const environmentCommand = extractCliSpec(program, "1.0.0").commands[0]
    ?.commands[0];

  const flags = environmentCommand?.options.map((option) => option.flags) ?? [];

  expect(flags).toEqual(
    expect.arrayContaining([
      "-y, --yes",
      "--name <name>",
      "--account <subscription-id>",
      "--location <subscription-id=region>",
      "--prefix <prefix>",
      "--domain <domain>",
      "--cost-center <cost-center>",
      "--owner <owner>",
      "--gh-app-runner-id <id>",
      "--gh-app-runner-client-id <client-id>",
      "--gh-app-runner-installation-id <installation-id>",
      "--gh-app-runner-private-key-path <private-key-path>",
    ]),
  );
  expect(
    flags.filter((flag) =>
      /^--(?:runner-app-id|client-id|installation-id|private-key-path)(?: |$)/.test(
        flag,
      ),
    ),
  ).toEqual([]);
  const help = program.commands[0]?.commands[0]?.helpInformation();
  expect(help).toContain("--gh-app-runner-client-id");
  expect(help).not.toMatch(
    /^\s+--(?:runner-app-id|client-id|installation-id|private-key-path)\s/m,
  );
});

describe("makeAddCommand", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("MISE_SHELL", "zsh");
    mocks.getPlopInstance.mockResolvedValue({});
    mocks.collectDeploymentEnvironmentPayload.mockResolvedValue({
      generator: {},
      payload,
    });
    mocks.runDeploymentEnvironmentActions.mockResolvedValue(payload);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes provided flags to the deployment environment generator as prefilled answers", async () => {
    const program = makeProgram();

    await program.parseAsync([
      "node",
      "dx",
      "add",
      "environment",
      "--name",
      "dev",
      "--account",
      "sub-123",
      "--account",
      "sub-456",
      "--location",
      "sub-123=italynorth",
      "--location",
      "sub-456=westeurope",
      "--prefix",
      "dx",
      "--domain",
      "payments",
      "--cost-center",
      "TS330 - PDND & INTEROPERABILITA'",
      "--owner",
      " DX Platform ",
    ]);

    expect(mocks.collectDeploymentEnvironmentPayload).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      undefined,
      {
        env: {
          cloudAccountIds: ["sub-123", "sub-456"],
          locations: {
            "sub-123": "italynorth",
            "sub-456": "westeurope",
          },
          name: "dev",
          prefix: "dx",
        },
        tags: {
          CostCenter: "TS330 - PDND & INTEROPERABILITA'",
          Owner: "DX Platform",
        },
        workspace: {
          domain: "payments",
        },
      },
      false,
    );
    expect(mocks.runDeploymentEnvironmentActions).toHaveBeenCalledWith(
      expect.anything(),
      payload,
    );
  });

  it.each([
    [
      "prefixed",
      "--gh-app-runner-id",
      "--gh-app-runner-client-id",
      "--gh-app-runner-installation-id",
      "--gh-app-runner-private-key-path",
    ],
    [
      "legacy",
      "--runner-app-id",
      "--client-id",
      "--installation-id",
      "--private-key-path",
    ],
  ])(
    "passes %s Runner App flags to the deployment environment generator",
    async (_, idFlag, clientIdFlag, installationIdFlag, privateKeyPathFlag) => {
      const program = makeProgram();
      const tempDir = await mkdtemp(path.join(tmpdir(), "dx-cli-add-command-"));
      const privateKeyPath = path.join(tempDir, "runner-app.pem");

      await writeFile(privateKeyPath, "private-key-from-file\n");

      try {
        await program.parseAsync([
          "node",
          "dx",
          "add",
          "environment",
          "--yes",
          idFlag,
          "app-id",
          clientIdFlag,
          "app-client-id",
          installationIdFlag,
          "installation-id",
          privateKeyPathFlag,
          privateKeyPath,
        ]);

        expect(mocks.collectDeploymentEnvironmentPayload).toHaveBeenCalledWith(
          expect.anything(),
          expect.anything(),
          undefined,
          {
            init: {
              confirm: true,
              runnerAppCredentials: {
                clientId: "app-client-id",
                id: "app-id",
                installationId: "installation-id",
                key: "private-key-from-file\n",
              },
            },
          },
          false,
        );
      } finally {
        await rm(tempDir, { force: true, recursive: true });
      }
    },
  );

  it("rejects an empty private key file", async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), "dx-cli-add-command-"));
    const privateKeyPath = path.join(tempDir, "runner-app.pem");

    await writeFile(privateKeyPath, "   \n");

    try {
      await expect(
        getEnvironmentInitialAnswers(
          parseAddEnvironmentCommandOptions({ privateKeyPath }),
        ),
      ).rejects.toThrow(/Private key file at .* is empty\./);
    } finally {
      await rm(tempDir, { force: true, recursive: true });
    }
  });

  it("rejects malformed location mappings with a validation error", async () => {
    expect(() =>
      parseAddEnvironmentCommandOptions({
        account: ["sub-123"],
        location: ["sub-123"],
      }),
    ).toThrow(/Invalid add environment command options/);
  });
});

describe("add environment tag options", () => {
  it("trims owner values and rejects invalid cost centers", () => {
    expect(
      parseAddEnvironmentCommandOptions({
        costCenter: "TS000 - TECNOLOGIA & SERVIZI",
        owner: " DX Platform ",
      }),
    ).toMatchObject({
      costCenter: "TS000 - TECNOLOGIA & SERVIZI",
      owner: "DX Platform",
    });
    expect(() =>
      parseAddEnvironmentCommandOptions({
        costCenter: "TS000",
      }),
    ).toThrow(/Invalid add environment command options/);
    expect(() =>
      parseAddEnvironmentCommandOptions({
        owner: "   ",
      }),
    ).toThrow(/Invalid add environment command options/);
  });
});

describe("makeAddCommand tenant-qualified environments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("MISE_SHELL", "zsh");
    mocks.getPlopInstance.mockResolvedValue({});
    mocks.collectDeploymentEnvironmentPayload.mockResolvedValue({
      generator: {},
      payload,
    });
    mocks.runDeploymentEnvironmentActions.mockResolvedValue(payload);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("accepts tenant-qualified environment names for multi-tenant scaffolding", async () => {
    const program = makeProgram();

    await program.parseAsync([
      "node",
      "dx",
      "add",
      "environment",
      "--name",
      "CED-Prod",
      "--prefix",
      "CED",
    ]);

    expect(mocks.collectDeploymentEnvironmentPayload).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      undefined,
      {
        env: {
          name: "ced-prod",
          prefix: "ced",
        },
      },
      false,
    );
  });
});
