/**
 * Tests for confirmGitHubRepoCreation in the init command.
 */

import chalk from "chalk";
import { Command } from "commander";
import { ExecaError } from "execa";
import inquirer from "inquirer";
import { okAsync } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockDeep } from "vitest-mock-extended";

import type { AuthorizationService } from "../../../../domain/authorization.js";
import type { CommandPresenter } from "../../../../domain/command-presenter.js";
import type { GitHubAuthFactory } from "../../../../domain/dependencies.js";
import type { GitHubService } from "../../../../domain/github.js";
import type { Payload as MonorepoPayload } from "../../../plop/generators/monorepo/index.js";

const mocks = vi.hoisted(() => {
  type ExecaTemplate = (
    strings: TemplateStringsArray,
    ...values: readonly unknown[]
  ) => Promise<{ stdout: string }>;

  const reportError = vi.fn();
  const reportResult = vi.fn();
  const trackStepMock = vi.fn();
  const presenter: CommandPresenter = {
    reportError,
    reportResult,
    trackStep: async <T>(name: string, task: () => Promise<T>) => {
      trackStepMock(name, task);
      return task();
    },
  };

  return {
    assertGitHubPackagesRegistryLogin: vi.fn(),
    collectMonorepoPayload: vi.fn(),
    createCommandPresenter: vi.fn(() => presenter),
    execa$: vi.fn<() => ExecaTemplate>(
      () => () => Promise.resolve({ stdout: "" }),
    ),
    getGitRemoteUrl: vi.fn(
      (owner: string, repositoryName: string, protocol: "https" | "ssh") =>
        protocol === "ssh"
          ? `git@github.com:${owner}/${repositoryName}.git`
          : `https://github.com/${owner}/${repositoryName}.git`,
    ),
    getPlopInstance: vi.fn(),
    preflightGitHubAuthentication: vi.fn(),
    presenter,
    reportError,
    reportResult,
    resolveGitProtocol: vi.fn(async () => "https" as const),
    resolveOutputMode: vi.fn(
      (_env: unknown, output: "json" | "text" | undefined) => output ?? "text",
    ),
    runGitNetworkCommand: vi.fn(async () => ({ stderr: "", stdout: "" })),
    runMonorepoActions: vi.fn(),
    tf$: vi.fn((...args: unknown[]): unknown => {
      void args;
      return Promise.resolve({
        stdout: '{"user":{"name":"test@example.com"}}',
      });
    }),
    trackStepMock,
  };
});

vi.mock("inquirer");
vi.mock("ora", () => ({
  oraPromise: <T>(promise: Promise<T>) => promise,
}));
vi.mock("execa", async (importOriginal) => {
  const actual = await importOriginal<typeof import("execa")>();

  return { ...actual, $: mocks.execa$ };
});
vi.mock("../../../plop/index.js", () => ({
  collectMonorepoPayload: mocks.collectMonorepoPayload,
  getPlopInstance: mocks.getPlopInstance,
  runMonorepoActions: mocks.runMonorepoActions,
}));
vi.mock("../../../execa/terraform.js", () => ({ tf$: mocks.tf$ }));
vi.mock("../../../github/packages.js", () => ({
  assertGitHubPackagesRegistryLogin: mocks.assertGitHubPackagesRegistryLogin,
}));
vi.mock("../../../github/git-auth.js", () => ({
  getGitRemoteUrl: mocks.getGitRemoteUrl,
  preflightGitHubAuthentication: mocks.preflightGitHubAuthentication,
  resolveGitProtocol: mocks.resolveGitProtocol,
  runGitNetworkCommand: mocks.runGitNetworkCommand,
}));
vi.mock("../../presenters/index.js", () => ({
  createCommandPresenter: mocks.createCommandPresenter,
  resolveOutputMode: mocks.resolveOutputMode,
}));

import { extractCliSpec } from "../../spec.js";
import {
  confirmGitHubRepoCreation,
  getMonorepoInitialAnswers,
  makeInitCommand,
  mapGitRemoteAddError,
  parseInitCommandOptions,
} from "../init.js";

const makePayload = (
  overrides: Partial<MonorepoPayload> = {},
): MonorepoPayload => ({
  ownership: {
    namespaceType: "Organization",
    owners: ["@pagopa/devex"],
    reviewerTeams: ["devex"],
  },
  repoDescription: "A test repo",
  repoName: "test-repo",
  repoOwner: "pagopa",
  ...overrides,
});

const silentOutput = {
  writeErr: () => {
    /* silence stderr in tests */
  },
  writeOut: () => {
    /* silence stdout in tests */
  },
};

const runInitCommand = async (
  output: "json" | "text" = "json",
  gitHubService: GitHubService = mockDeep<GitHubService>(),
  publish = false,
) => {
  const requireGitHubAuth: GitHubAuthFactory = () =>
    okAsync({
      authorizationService: mockDeep<AuthorizationService>(),
      gitHubService,
    });
  const initCommand = makeInitCommand(requireGitHubAuth, { CI: false });
  initCommand.exitOverride().configureOutput(silentOutput);

  const program = new Command();
  program
    .exitOverride()
    .option("--output <mode>", "Output mode", output)
    .addCommand(initCommand);

  await program.parseAsync([
    "node",
    "dx",
    "--output",
    output,
    "init",
    ...(publish ? ["--publish"] : []),
  ]);
};

const makeExecaError = ({
  exitCode = 1,
  shortMessage,
  stderr = "",
}: {
  exitCode?: number;
  shortMessage: string;
  stderr?: string;
}): ExecaError => {
  const error = new ExecaError();
  error.exitCode = exitCode;
  error.shortMessage = shortMessage;
  error.stderr = stderr;
  return error;
};

const getErrorMessage = (value: unknown): string =>
  value instanceof Error ? value.message : "";

describe("confirmGitHubRepoCreation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns the provided publish choice without prompting again", async () => {
    const result = await confirmGitHubRepoCreation(makePayload(), false);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe(false);
    expect(inquirer.prompt).not.toHaveBeenCalled();
  });

  it("returns true when the user confirms", async () => {
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: true });

    const result = await confirmGitHubRepoCreation(makePayload());

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe(true);
  });

  it("returns false when the user declines", async () => {
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: false });

    const result = await confirmGitHubRepoCreation(makePayload());

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBe(false);
  });

  it("prompts with the correct repository name and owner", async () => {
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: true });

    const payload = makePayload({ repoName: "my-repo", repoOwner: "my-org" });
    await confirmGitHubRepoCreation(payload);

    expect(inquirer.prompt).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("my-org/my-repo"),
        type: "confirm",
      }),
    );
  });

  it("returns an error result when the prompt rejects", async () => {
    const cause = new Error("non-interactive TTY");
    vi.mocked(inquirer.prompt).mockRejectedValue(cause);

    const result = await confirmGitHubRepoCreation(makePayload());

    expect(result.isErr()).toBe(true);
    const err = result._unsafeUnwrapErr();
    expect(err).toBeInstanceOf(Error);
    expect(err.cause).toBe(cause);
  });
});

describe("parseInitCommandOptions", () => {
  it("accepts repeated code owners and rejects explicit blank owners", () => {
    expect(
      parseInitCommandOptions({ codeOwners: [" @alice ", "@pagopa/team"] }),
    ).toEqual({ codeOwners: ["@alice", "@pagopa/team"] });
    expect(() => parseInitCommandOptions({ codeOwners: [" "] })).toThrow(
      "Invalid init command options",
    );
  });

  it("returns the provided init flags", () => {
    expect(
      parseInitCommandOptions({
        description: "My DX workspace",
        name: "my-dx-workspace",
        owner: "pagopa",
        publish: true,
      }),
    ).toEqual({
      description: "My DX workspace",
      name: "my-dx-workspace",
      owner: "pagopa",
      publish: true,
    });
  });

  it("formats blank string validation errors with zod context", () => {
    expect(() =>
      parseInitCommandOptions({
        name: "   ",
      }),
    ).toThrow(/name/);
  });
});

describe("getMonorepoInitialAnswers", () => {
  it("maps init CLI options to the monorepo payload keys", () => {
    expect(
      getMonorepoInitialAnswers({
        codeOwners: ["@alice", "@pagopa/team"],
        description: "My DX workspace",
        name: "my-dx-workspace",
        owner: "pagopa",
        publish: true,
      }),
    ).toEqual({
      codeOwners: ["@alice", "@pagopa/team"],
      publishToGitHub: true,
      repoDescription: "My DX workspace",
      repoName: "my-dx-workspace",
      repoOwner: "pagopa",
    });
  });
});

describe("mapGitRemoteAddError", () => {
  it("explains how to recover when the 'origin' remote already exists (exit code 3)", () => {
    const cause = makeExecaError({
      exitCode: 3,
      shortMessage: "Command failed: git remote add origin",
    });

    const error = mapGitRemoteAddError(cause);

    expect(error.message).toContain("already exists");
    expect(error.message).toContain("git remote remove origin");
    expect(error.cause).toBe(cause);
  });

  it("falls back to the remote-setup message for other git exit codes", () => {
    const cause = makeExecaError({
      exitCode: 1,
      shortMessage: "Command failed: git remote add origin",
    });

    const error = mapGitRemoteAddError(cause);

    expect(error.message).toBe(
      "Failed to set up the local git repository and its 'origin' remote.",
    );
    expect(error.cause).toBe(cause);
  });

  it("falls back to the remote-setup message for non-Execa errors", () => {
    const cause = new Error("spawn git ENOENT");

    const error = mapGitRemoteAddError(cause);

    expect(error.message).toBe(
      "Failed to set up the local git repository and its 'origin' remote.",
    );
    expect(error.cause).toBe(cause);
  });
});

const registerInitCommandHooks = () => {
  const payload = makePayload();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("MISE_SHELL", "zsh");
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: false });
    mocks.preflightGitHubAuthentication.mockResolvedValue(undefined);
    mocks.getPlopInstance.mockResolvedValue({});
    mocks.collectMonorepoPayload.mockResolvedValue({ generator: {}, payload });
    mocks.runMonorepoActions.mockResolvedValue(payload);
    vi.spyOn(process, "chdir").mockImplementation(() => undefined);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });
};

describe("makeInitCommand options", () => {
  registerInitCommandHooks();
  it("registers flags for every init input", () => {
    const requireGitHubAuth: GitHubAuthFactory = () =>
      okAsync({
        authorizationService: mockDeep<AuthorizationService>(),
        gitHubService: mockDeep<GitHubService>(),
      });
    const command = makeInitCommand(requireGitHubAuth, { CI: false });

    const flags = command.options.flatMap((option) => [
      option.flags,
      option.long,
    ]);

    expect(flags).toEqual(
      expect.arrayContaining([
        "--name <name>",
        "--owner <owner>",
        "--code-owner <@user|@org/team>",
        "--description <description>",
        "--publish",
      ]),
    );
  });

  it("exposes the ownership contract in help and the generated spec", () => {
    const command = makeInitCommand(
      () =>
        okAsync({
          authorizationService: mockDeep<AuthorizationService>(),
          gitHubService: mockDeep<GitHubService>(),
        }),
      { CI: false },
    );
    const help = command.helpInformation().replace(/\s+/g, " ");
    expect(help).toContain("GitHub organization that will own the repository");
    expect(help).toContain("at least one is required");
    expect(help).not.toContain("personal repository owner");
    const spec = extractCliSpec(new Command().addCommand(command), "0.0.0");
    expect(spec.commands[0]?.options).toContainEqual(
      expect.objectContaining({
        description: expect.stringContaining("repeatable"),
        flags: "--code-owner <@user|@org/team>",
      }),
    );
  });

  it("forwards every repeated code-owner flag into payload collection", async () => {
    const command = makeInitCommand(
      () =>
        okAsync({
          authorizationService: mockDeep<AuthorizationService>(),
          gitHubService: mockDeep<GitHubService>(),
        }),
      { CI: true },
    );
    await new Command()
      .addCommand(command)
      .parseAsync(
        [
          "init",
          "--name",
          "test-repo",
          "--code-owner",
          "@alice",
          "--code-owner",
          "@pagopa/devex",
        ],
        { from: "user" },
      );
    expect(mocks.collectMonorepoPayload).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      { codeOwners: ["@alice", "@pagopa/devex"], repoName: "test-repo" },
      { nonInteractive: true },
    );
    expect(command.opts()).toMatchObject({
      codeOwners: ["@alice", "@pagopa/devex"],
    });
    expect(command.opts()).not.toHaveProperty("codeOwner");
    expect(inquirer.prompt).not.toHaveBeenCalled();
  });
});

describe("init ownership guidance", () => {
  registerInitCommandHooks();
  it("reports selected owners and pending grants in publication-skipped JSON results", async () => {
    await runInitCommand("json");
    expect(mocks.reportResult).toHaveBeenCalledWith(
      expect.objectContaining({
        ownership: expect.objectContaining({
          authorizationRepository:
            "https://github.com/pagopa/eng-github-authorization",
          owners: ["@pagopa/devex"],
          permissionStatus: "manual-authorization-required",
          reviewerTeams: ["devex"],
        }),
      }),
    );
  });

  it.each([true, false])(
    "prints authorization guidance when scaffold PR creation succeeds: %s",
    async (succeeds) => {
      const output = vi
        .spyOn(console, "log")
        .mockImplementation(() => undefined);
      const github = mockDeep<GitHubService>();
      if (succeeds) {
        github.createPullRequest.mockResolvedValue({
          url: "https://github.com/pagopa/test-repo/pull/1",
        });
      } else {
        github.createPullRequest.mockRejectedValue(
          new Error("Cannot create scaffold PR"),
        );
      }
      mocks.tf$.mockImplementation((...args: unknown[]) =>
        Array.isArray(args[0])
          ? Promise.resolve({ stdout: "ok" })
          : () => Promise.resolve({ stdout: "" }),
      );
      await runInitCommand("text", github, true);
      const text = output.mock.calls.flat().join("\n");
      expect(text).toContain(
        "Open a PR in https://github.com/pagopa/eng-github-authorization",
      );
      expect(text).toContain("@pagopa/devex");
      expect(text).toContain("Write access");
      expect(text).toContain("not been validated or granted");
      expect(github.createPullRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Scaffold repository",
        }),
      );
    },
  );

  it("prints authorization guidance when publication is skipped", async () => {
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await runInitCommand("text");
    expect(output.mock.calls.flat().join("\n")).toContain(
      "grant @pagopa/devex repository Write access",
    );
  });
});

describe("makeInitCommand execution", () => {
  const payload = makePayload();
  registerInitCommandHooks();
  it("stops before Terraform apply when GitHub authentication preflight fails", async () => {
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: true });
    mocks.preflightGitHubAuthentication.mockRejectedValue(
      new Error("HTTPS authentication is missing the `workflow` scope."),
    );
    let terraformApplyCalled = false;
    mocks.tf$.mockImplementation((...args: unknown[]) =>
      Array.isArray(args[0])
        ? Promise.resolve({ stdout: '{"user":{"name":"test@example.com"}}' })
        : (strings: TemplateStringsArray) => {
            if (strings.join("").includes("terraform apply")) {
              terraformApplyCalled = true;
            }
            return Promise.resolve({ stdout: "" });
          },
    );

    await runInitCommand("json", mockDeep<GitHubService>(), true);

    expect(terraformApplyCalled).toBe(false);
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "HTTPS authentication is missing the `workflow` scope.",
      }),
    );
  });

  it("uses the command presenter to report json progress and results", async () => {
    await runInitCommand("json");

    expect(mocks.trackStepMock).toHaveBeenCalledWith(
      "Checking GitHub Packages registry login...",
      expect.any(Function),
    );
    expect(mocks.trackStepMock).toHaveBeenCalledWith(
      "Checking mise installation...",
      expect.any(Function),
    );
    expect(mocks.reportResult).toHaveBeenCalledWith(
      expect.objectContaining({
        gitHubRepoCreationSkipped: true,
        payload,
      }),
    );
  });

  it("prints the getting-started documentation URL without trailing punctuation", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await runInitCommand("text");

    expect(log).toHaveBeenCalledWith(
      `3. Visit ${chalk.underline("https://dx.pagopa.it/docs/getting-started")} to deploy your first project\n`,
    );
  });

  it("initializes the Terraform projects even when the publication is declined", async () => {
    const commands: string[] = [];
    mocks.execa$.mockImplementation(
      () =>
        (strings: TemplateStringsArray, ...values: readonly unknown[]) => {
          commands.push(
            strings.reduce(
              (fullCommand, string, index) =>
                `${fullCommand}${string}${values[index] ?? ""}`,
              "",
            ),
          );
          return Promise.resolve({ stdout: "" });
        },
    );

    await runInitCommand("json");

    expect(commands).toEqual([
      "mise exec -- pnpm exec nx run-many -t init --projects=repository",
    ]);
    expect(mocks.reportResult).toHaveBeenCalledWith(
      expect.objectContaining({ gitHubRepoCreationSkipped: true }),
    );
  });

  it("uses the command presenter to report json errors", async () => {
    const error = new Error("generator failed");
    mocks.runMonorepoActions.mockRejectedValue(error);

    await runInitCommand("json");

    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Failed to run the generator: generator failed",
      }),
    );
    expect(process.exitCode).toBe(1);
  });

  it("uses Commander error handling for text errors", async () => {
    const error = new Error("generator failed");
    mocks.runMonorepoActions.mockRejectedValue(error);

    await expect(runInitCommand("text")).rejects.toMatchObject({
      code: "commander.error",
      exitCode: 1,
    });
    expect(mocks.reportError).not.toHaveBeenCalled();
  });

  it("reports the terraform apply failure details when GitHub repository creation fails", async () => {
    vi.mocked(inquirer.prompt).mockResolvedValue({ confirm: true });
    const terraformError = makeExecaError({
      shortMessage:
        "Command failed with exit code 1: mise exec -- terraform apply -auto-approve",
      stderr: "Error: repository already exists",
    });
    const repoTerraform = vi.fn((strings: TemplateStringsArray) =>
      strings.join("").includes("apply")
        ? Promise.reject(terraformError)
        : Promise.resolve({ stdout: "" }),
    );
    mocks.tf$.mockImplementation((...args: unknown[]) =>
      Array.isArray(args[0])
        ? Promise.resolve({ stdout: '{"user":{"name":"test@example.com"}}' })
        : repoTerraform,
    );

    await runInitCommand("json", mockDeep<GitHubService>(), true);

    const reportedError = mocks.reportError.mock.lastCall?.[0];
    expect(reportedError).toMatchObject({ cause: terraformError });
    const message = getErrorMessage(reportedError);
    expect(message).toContain(
      "Terraform apply failed while creating the GitHub repository.",
    );
    expect(message).toContain(
      "Command failed with exit code 1: mise exec -- terraform apply -auto-approve",
    );
    expect(repoTerraform.mock.calls[0]?.[0].join("")).toContain(
      "mise exec -- terraform apply -auto-approve",
    );
    expect(message).toContain("Error: repository already exists");
    expect(message).not.toContain("Failed to create GitHub repository.");
  });
});
