/**
 * Tests Git protocol resolution and network preflight used by repository
 * publication in the init command.
 */

import { describe, expect, it, vi } from "vitest";

vi.mock("execa", () => ({
  $: vi.fn(),
}));

import { Repository } from "../../../domain/github.js";
import {
  getGitNetworkArguments,
  preflightGitHubAuthentication,
  resolveGitProtocol,
  runGitNetworkCommand,
} from "../git-auth.js";

type CommandRunner = NonNullable<
  Parameters<typeof preflightGitHubAuthentication>[3]
>;

const commandResult = (stdout = "", exitCode = 0, stderr = "") => ({
  exitCode,
  failed: exitCode !== 0,
  stderr,
  stdout,
});

const authenticatedHost = {
  active: true,
  scopes: "repo, workflow",
  state: "success",
  tokenSource: "keyring",
};

const createHttpsRunner = (hosts: unknown[], version = "2.81.1") =>
  vi
    .fn<CommandRunner>()
    .mockResolvedValueOnce(commandResult(`gh version ${version}\n`))
    .mockResolvedValueOnce(
      commandResult(JSON.stringify({ hosts: { "github.com": hosts } })),
    );

describe("resolveGitProtocol", () => {
  it("defaults to HTTPS when gh does not configure a git protocol", async () => {
    const result = await resolveGitProtocol(async () => ({
      exitCode: 1,
      failed: true,
      stderr: "",
      stdout: "",
    }));

    expect(result).toBe("https");
  });

  it("uses SSH when gh configures SSH", async () => {
    const result = await resolveGitProtocol(async () => ({
      exitCode: 0,
      failed: false,
      stderr: "",
      stdout: "ssh\n",
    }));

    expect(result).toBe("ssh");
  });
});

describe("Git network operations", () => {
  it("uses the preferred HTTPS remote", () => {
    const repository = new Repository("dx", "pagopa");
    expect(repository.getRemoteUrl("https")).toBe(
      "https://github.com/pagopa/dx.git",
    );
  });

  it("uses the preferred SSH remote", () => {
    const repository = new Repository("dx", "pagopa");
    expect(repository.getRemoteUrl("ssh")).toBe("git@github.com:pagopa/dx.git");
  });

  it("adds gh credential helpers only to HTTPS git arguments", async () => {
    await expect(
      getGitNetworkArguments("https", ["fetch", "origin", "main"]),
    ).resolves.toEqual([
      "-c",
      "credential.helper=",
      "-c",
      "credential.helper=!gh auth git-credential",
      "fetch",
      "origin",
      "main",
    ]);
  });

  it("uses a bounded SSH command when none is configured", async () => {
    const runner = vi
      .fn<CommandRunner>()
      .mockResolvedValue(commandResult("", 1));

    await expect(
      getGitNetworkArguments("ssh", ["fetch", "origin", "main"], runner),
    ).resolves.toEqual([
      "-c",
      "core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10",
      "fetch",
      "origin",
      "main",
    ]);
  });

  it.each(["fetch", "push"])(
    "preserves the configured SSH key and proxy for %s",
    async (operation) => {
      const runner = vi
        .fn<CommandRunner>()
        .mockResolvedValueOnce(
          commandResult(
            'ssh -i "/tmp/key with spaces" -o ProxyCommand="proxy %h %p"\n',
          ),
        )
        .mockResolvedValueOnce(commandResult());

      await runGitNetworkCommand("ssh", [operation, "origin", "main"], runner);

      expect(runner).toHaveBeenLastCalledWith(
        "git",
        [operation, "origin", "main"],
        { reject: false },
      );
    },
  );

  it("surfaces Git configuration failures without running the network operation", async () => {
    const runner = vi
      .fn<CommandRunner>()
      .mockResolvedValue(commandResult("", 128, "could not read config"));

    await expect(
      runGitNetworkCommand("ssh", ["fetch", "origin", "main"], runner),
    ).rejects.toThrow("could not read config");
    expect(runner).toHaveBeenCalledTimes(1);
  });

  it("throws when a network git command fails", async () => {
    const runner = vi
      .fn<CommandRunner>()
      .mockResolvedValue(commandResult("", 128, "authentication failed"));

    await expect(
      runGitNetworkCommand("https", ["push", "-u", "origin", "main"], runner),
    ).rejects.toThrow("Git network command failed");
  });
});

describe("SSH authentication preflight", () => {
  it("accepts GitHub's authenticated response before the repository exists", async () => {
    const runner = vi
      .fn<CommandRunner>()
      .mockResolvedValueOnce(commandResult("", 1))
      .mockResolvedValueOnce(
        commandResult(
          "",
          128,
          "ERROR: Repository not found.\nfatal: Could not read from remote repository.",
        ),
      );

    await expect(
      preflightGitHubAuthentication("pagopa", "new-repository", "ssh", runner),
    ).resolves.toBeUndefined();
  });

  it("preserves a configured non-OpenSSH client during preflight", async () => {
    const runner = vi
      .fn<CommandRunner>()
      .mockResolvedValueOnce(commandResult("plink -batch -i custom-key.ppk\n"))
      .mockResolvedValueOnce(commandResult("", 2));

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "ssh", runner),
    ).resolves.toBeUndefined();
    expect(runner).toHaveBeenLastCalledWith(
      "git",
      ["ls-remote", "--exit-code", "git@github.com:pagopa/dx.git", "HEAD"],
      { reject: false },
    );
  });

  it.each([
    "Permission denied (publickey).",
    "Host key verification failed.",
    "ssh: connect to host github.com port 22: Operation timed out",
    "fatal: unexpected Repository not found failure",
  ])(
    "rejects other exit-128 failures and includes stderr: %s",
    async (stderr) => {
      const failure = commandResult("", 128, stderr);
      const runner = vi
        .fn<CommandRunner>()
        .mockResolvedValueOnce(commandResult("", 1))
        .mockResolvedValueOnce(failure);
      const preflight = preflightGitHubAuthentication(
        "pagopa",
        "dx",
        "ssh",
        runner,
      );

      await expect(preflight).rejects.toThrow(stderr);
      await expect(preflight).rejects.toMatchObject({ cause: failure });
    },
  );
});

describe("HTTPS authentication preflight", () => {
  it("rejects a valid stored token without the workflow scope", async () => {
    const runner = createHttpsRunner([
      { ...authenticatedHost, scopes: "repo" },
    ]);

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow(
      "missing the `workflow` scope. Run `gh auth refresh --hostname github.com --scopes workflow`",
    );
  });

  it.each(["2.81.0", "2.81.1"])(
    "accepts GitHub CLI %s with a valid workflow-scoped token",
    async (version) => {
      const runner = createHttpsRunner([authenticatedHost], version);

      await expect(
        preflightGitHubAuthentication("pagopa", "dx", "https", runner),
      ).resolves.toBeUndefined();
    },
  );

  it("rejects versions without JSON auth status support", async () => {
    const runner = createHttpsRunner([authenticatedHost], "2.80.0");

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow("GitHub CLI 2.81.0 or later");
  });

  it("explains that gh may need to be installed when it cannot execute", async () => {
    const runner = vi.fn<CommandRunner>().mockResolvedValue({
      failed: true,
      stderr: "spawn gh ENOENT",
      stdout: "",
    });

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow("Install or upgrade `gh`");
  });

  it("reports failed authentication instead of missing scopes", async () => {
    const runner = createHttpsRunner([
      {
        active: true,
        error: "HTTP 401: Bad credentials",
        state: "error",
        tokenSource: "keyring",
      },
      { ...authenticatedHost, active: false },
    ]);
    const preflight = preflightGitHubAuthentication(
      "pagopa",
      "dx",
      "https",
      runner,
    );

    await expect(preflight).rejects.toThrow("HTTP 401: Bad credentials");
    await expect(preflight).rejects.toThrow("gh auth login");
    await expect(preflight).rejects.not.toThrow("missing the `workflow` scope");
  });

  it("reports connectivity guidance for an authentication timeout", async () => {
    const runner = createHttpsRunner([
      {
        active: true,
        error: "request timed out",
        state: "timeout",
        tokenSource: "keyring",
      },
    ]);
    const preflight = preflightGitHubAuthentication(
      "pagopa",
      "dx",
      "https",
      runner,
    );

    await expect(preflight).rejects.toThrow("network connection");
    await expect(preflight).rejects.toThrow("request timed out");
    await expect(preflight).rejects.not.toThrow("gh auth refresh");
  });

  it("requires login when there is no active account", async () => {
    const runner = createHttpsRunner([{ ...authenticatedHost, active: false }]);

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow("gh auth login");
  });

  it.each([
    { state: "error", tokenSource: "GH_TOKEN" },
    { state: "error", tokenSource: "GITHUB_TOKEN" },
    { state: "success", tokenSource: "GH_TOKEN" },
    { state: "success", tokenSource: "GITHUB_TOKEN" },
  ])(
    "explains how to replace or unset $tokenSource for state $state",
    async ({ state, tokenSource }) => {
      const runner = createHttpsRunner([
        { ...authenticatedHost, scopes: "repo", state, tokenSource },
      ]);
      const preflight = preflightGitHubAuthentication(
        "pagopa",
        "dx",
        "https",
        runner,
      );

      await expect(preflight).rejects.toThrow(`Replace \`${tokenSource}\``);
      await expect(preflight).rejects.toThrow("unset it");
    },
  );
});
