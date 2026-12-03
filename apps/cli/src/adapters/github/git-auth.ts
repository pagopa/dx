/**
 * Resolves GitHub Git authentication for DX CLI operations without modifying
 * the user's global Git or GitHub configuration.
 */

import { execa } from "execa";
import semverCoerce from "semver/functions/coerce.js";
import semverGte from "semver/functions/gte.js";
import { z } from "zod";

import type { GitProtocol } from "../../domain/github.js";

import { Repository } from "../../domain/github.js";

type CommandResult = {
  exitCode?: number;
  failed: boolean;
  stderr: string;
  stdout: string;
};

type CommandRunner = (
  file: string,
  arguments_: readonly string[],
  options?: { reject: false },
) => Promise<CommandResult>;

const defaultCommandRunner: CommandRunner = async (file, arguments_, options) =>
  execa(file, arguments_, options);

const ghAuthStatusSchema = z.object({
  hosts: z.object({
    "github.com": z
      .array(
        z.object({
          active: z.boolean().optional(),
          scopes: z.union([z.string(), z.array(z.string())]).optional(),
        }),
      )
      .optional(),
  }),
});

export const resolveGitProtocol = async (
  runner: CommandRunner = defaultCommandRunner,
): Promise<GitProtocol> => {
  const result = await runner(
    "gh",
    ["config", "get", "git_protocol", "--host", "github.com"],
    { reject: false },
  );

  if (result.failed || result.exitCode !== 0) {
    return "https";
  }

  return result.stdout.trim() === "ssh" ? "ssh" : "https";
};

export const getGitNetworkArguments = (
  protocol: GitProtocol,
  arguments_: readonly string[],
): readonly string[] =>
  protocol === "https"
    ? [
        "-c",
        "credential.helper=",
        "-c",
        "credential.helper=!gh auth git-credential",
        ...arguments_,
      ]
    : [
        "-c",
        "core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10",
        ...arguments_,
      ];

export const runGitNetworkCommand = async (
  protocol: GitProtocol,
  arguments_: readonly string[],
  runner: CommandRunner = defaultCommandRunner,
): Promise<CommandResult> => {
  const result = await runner(
    "git",
    getGitNetworkArguments(protocol, arguments_),
    {
      reject: false,
    },
  );
  if (result.failed || result.exitCode !== 0) {
    throw new Error(`Git network command failed: git ${arguments_.join(" ")}`, {
      cause: result,
    });
  }
  return result;
};

export const preflightGitHubAuthentication = async (
  owner: string,
  repositoryName: string,
  protocol: GitProtocol,
  runner: CommandRunner = defaultCommandRunner,
): Promise<void> => {
  const repository = new Repository(repositoryName, owner);
  if (protocol === "ssh") {
    const remote = repository.getRemoteUrl(protocol);
    const result = await runner(
      "git",
      [
        "-c",
        "core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10",
        "ls-remote",
        "--exit-code",
        remote,
        "HEAD",
      ],
      { reject: false },
    );

    if (result.exitCode !== 0 && result.exitCode !== 2) {
      throw new Error(
        "SSH authentication preflight failed. Create and register an SSH key with GitHub, then try again.",
        { cause: result },
      );
    }
    return;
  }

  const versionResult = await runner("gh", ["--version"], { reject: false });
  const version = semverCoerce(versionResult.stdout);
  // gh 2.81.0 and earlier cannot reliably provide the JSON auth host data
  // containing OAuth scopes; require the first version with scope support.
  if (
    versionResult.failed ||
    versionResult.exitCode !== 0 ||
    version === null ||
    !semverGte(version, "2.81.1")
  ) {
    throw new Error(
      "HTTPS preflight requires GitHub CLI greater than 2.81.0. Upgrade `gh` and try again.",
      { cause: versionResult },
    );
  }

  const authResult = await runner(
    "gh",
    ["auth", "status", "--hostname", "github.com", "--json", "hosts"],
    { reject: false },
  );
  if (authResult.failed || authResult.exitCode !== 0) {
    throw new Error(
      "HTTPS authentication preflight failed. Run `gh auth refresh --scopes workflow` and try again.",
      { cause: authResult },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(authResult.stdout);
  } catch (cause) {
    throw new Error("GitHub CLI returned invalid authentication status.", {
      cause,
    });
  }

  const status = ghAuthStatusSchema.safeParse(parsed);
  if (!status.success) {
    throw new Error("GitHub CLI returned invalid authentication status.", {
      cause: status.error,
    });
  }

  const activeHosts = status.data.hosts["github.com"]?.filter(
    (host) => host.active !== false,
  );
  const hasWorkflowScope = activeHosts?.some((host) => {
    if (Array.isArray(host.scopes)) {
      return host.scopes.includes("workflow");
    }
    return host.scopes?.split(",").some((scope) => scope.trim() === "workflow");
  });

  if (!hasWorkflowScope) {
    throw new Error(
      "HTTPS authentication is missing the `workflow` scope. Run `gh auth refresh --scopes workflow` and try again.",
      { cause: authResult },
    );
  }
};
