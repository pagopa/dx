/**
 * Resolves GitHub Git authentication for DX CLI operations without modifying
 * the user's global Git or GitHub configuration.
 */

import { execa } from "execa";
import { z } from "zod";

export type GitProtocol = "https" | "ssh";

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

const defaultCommandRunner: CommandRunner = async (
  file,
  arguments_,
  options,
) => execa(file, arguments_, options);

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

export const getGitRemoteUrl = (
  owner: string,
  repositoryName: string,
  protocol: GitProtocol,
): string =>
  protocol === "ssh"
    ? `git@github.com:${owner}/${repositoryName}.git`
    : `https://github.com/${owner}/${repositoryName}.git`;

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
    : ["-c", 'core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10', ...arguments_];

export const runGitNetworkCommand = async (
  protocol: GitProtocol,
  arguments_: readonly string[],
  runner: CommandRunner = defaultCommandRunner,
): Promise<CommandResult> => {
  const result = await runner("git", getGitNetworkArguments(protocol, arguments_), {
    reject: false,
  });
  if (result.failed || result.exitCode !== 0) {
    throw new Error(
      `Git network command failed: git ${arguments_.join(" ")}`,
      { cause: result },
    );
  }
  return result;
};

const parseGhVersion = (stdout: string): string | undefined => {
  const match = stdout.match(/gh version ([0-9]+\.[0-9]+\.[0-9]+)/);
  return match?.[1];
};

const isVersionGreaterThan281 = (version: string): boolean => {
  const [major, minor, patch] = version.split(".").map(Number);
  return (
    major > 2 ||
    (major === 2 && minor > 81) ||
    (major === 2 && minor === 81 && patch > 0)
  );
};

export const preflightGitHubAuthentication = async (
  owner: string,
  repositoryName: string,
  protocol: GitProtocol,
  runner: CommandRunner = defaultCommandRunner,
): Promise<void> => {
  if (protocol === "ssh") {
    const remote = getGitRemoteUrl(owner, repositoryName, protocol);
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
  const version = parseGhVersion(versionResult.stdout);
  if (
    versionResult.failed ||
    versionResult.exitCode !== 0 ||
    version === undefined ||
    !isVersionGreaterThan281(version)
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
