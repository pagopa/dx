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

export const ghAuthStatusSchema = z.object({
  hosts: z.object({
    "github.com": z
      .array(
        z.object({
          active: z.boolean(),
          error: z.string().optional(),
          scopes: z.union([z.string(), z.array(z.string())]).optional(),
          state: z.enum(["success", "error", "timeout"]),
          tokenSource: z.string(),
        }),
      )
      .optional(),
  }),
});

export type GitHubAuthStatus = z.infer<typeof ghAuthStatusSchema>;

const commandError = (message: string, result: CommandResult): Error =>
  new Error([message, result.stderr.trim()].filter(Boolean).join("\n"), {
    cause: result,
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

export const getGitNetworkArguments = async (
  protocol: GitProtocol,
  arguments_: readonly string[],
  runner: CommandRunner = defaultCommandRunner,
): Promise<readonly string[]> => {
  if (protocol === "https") {
    return [
      "-c",
      "credential.helper=",
      "-c",
      "credential.helper=!gh auth git-credential",
      ...arguments_,
    ];
  }

  const result = await runner("git", ["config", "--get", "core.sshCommand"], {
    reject: false,
  });
  if (!result.failed && result.exitCode === 0) {
    // Explicit commands may use non-OpenSSH clients; leave their options intact.
    return arguments_;
  }
  const isMissingCommand =
    result.exitCode === 1 &&
    result.stdout.trim() === "" &&
    result.stderr.trim() === "";
  if (!isMissingCommand) {
    throw commandError("Failed to read Git's core.sshCommand.", result);
  }

  return [
    "-c",
    "core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10",
    ...arguments_,
  ];
};

export const runGitNetworkCommand = async (
  protocol: GitProtocol,
  arguments_: readonly string[],
  runner: CommandRunner = defaultCommandRunner,
): Promise<CommandResult> => {
  const result = await runner(
    "git",
    await getGitNetworkArguments(protocol, arguments_, runner),
    {
      reject: false,
    },
  );
  if (result.failed || result.exitCode !== 0) {
    throw commandError(
      `Git network command failed: git ${arguments_.join(" ")}`,
      result,
    );
  }
  return result;
};

const preflightSshAuthentication = async (
  repository: Repository,
  runner: CommandRunner,
): Promise<void> => {
  const result = await runner(
    "git",
    await getGitNetworkArguments(
      "ssh",
      ["ls-remote", "--exit-code", repository.getRemoteUrl("ssh"), "HEAD"],
      runner,
    ),
    { reject: false },
  );

  // Terraform has not created the repository yet, but this response follows SSH authentication.
  const isMissingRepository =
    result.exitCode === 128 &&
    /^ERROR: Repository not found\.\r?$/m.test(result.stderr);
  if (result.exitCode !== 0 && result.exitCode !== 2 && !isMissingRepository) {
    throw commandError(
      "SSH authentication preflight failed. Check your SSH key and GitHub connection, then try again.",
      result,
    );
  }
};

const readGitHubAuthenticationStatus = async (
  runner: CommandRunner,
): Promise<{ result: CommandResult; status: GitHubAuthStatus }> => {
  const versionResult = await runner("gh", ["--version"], { reject: false });
  const version = semverCoerce(versionResult.stdout);
  // gh 2.81.0 introduced JSON auth status with OAuth scopes.
  if (
    versionResult.failed ||
    versionResult.exitCode !== 0 ||
    version === null ||
    !semverGte(version, "2.81.0")
  ) {
    throw commandError(
      "HTTPS preflight requires GitHub CLI 2.81.0 or later. Install or upgrade `gh` and try again.",
      versionResult,
    );
  }

  const authResult = await runner(
    "gh",
    ["auth", "status", "--hostname", "github.com", "--json", "hosts"],
    { reject: false },
  );
  if (authResult.failed || authResult.exitCode !== 0) {
    throw commandError(
      "HTTPS authentication preflight failed. Check your GitHub authentication and network connection, then try again.",
      authResult,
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

  return { result: authResult, status: status.data };
};

const authenticationGuidance = (
  tokenSource: string | undefined,
  operation: "login" | "refresh",
): string => {
  const command =
    operation === "refresh"
      ? "gh auth refresh --hostname github.com --scopes workflow"
      : "gh auth login --hostname github.com";
  if (tokenSource === "GH_TOKEN" || tokenSource === "GITHUB_TOKEN") {
    const scope = operation === "refresh" ? " with the `workflow` scope" : "";
    return `Replace \`${tokenSource}\` with a valid token${scope}, or unset it and run \`${command}\`.`;
  }
  return `Run \`${command}\` and try again.`;
};

const preflightHttpsAuthentication = async (
  runner: CommandRunner,
): Promise<void> => {
  const { result, status } = await readGitHubAuthenticationStatus(runner);
  const host = status.hosts["github.com"]?.find((entry) => entry.active);
  if (!host) {
    throw commandError(
      `HTTPS authentication has no active GitHub account. ${authenticationGuidance(undefined, "login")}`,
      result,
    );
  }

  if (host.state !== "success") {
    const guidance =
      host.state === "timeout"
        ? "Check your network connection to GitHub and try again."
        : `Check your GitHub credentials and connection. ${authenticationGuidance(host.tokenSource, "login")}`;
    throw commandError(
      [`HTTPS authentication preflight failed. ${guidance}`, host.error?.trim()]
        .filter(Boolean)
        .join("\n"),
      result,
    );
  }

  const scopes =
    typeof host.scopes === "string"
      ? host.scopes.split(",").map((scope) => scope.trim())
      : host.scopes;
  if (!scopes?.includes("workflow")) {
    throw commandError(
      `HTTPS authentication is missing the \`workflow\` scope. ${authenticationGuidance(host.tokenSource, "refresh")}`,
      result,
    );
  }
};

export const preflightGitHubAuthentication = async (
  owner: string,
  repositoryName: string,
  protocol: GitProtocol,
  runner: CommandRunner = defaultCommandRunner,
): Promise<void> =>
  protocol === "ssh"
    ? preflightSshAuthentication(new Repository(repositoryName, owner), runner)
    : preflightHttpsAuthentication(runner);
