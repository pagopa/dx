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

  it("adds gh credential helpers only to HTTPS git arguments", () => {
    expect(
      getGitNetworkArguments("https", ["fetch", "origin", "main"]),
    ).toEqual([
      "-c",
      "credential.helper=",
      "-c",
      "credential.helper=!gh auth git-credential",
      "fetch",
      "origin",
      "main",
    ]);
  });

  it("adds a bounded SSH command only to SSH git arguments", () => {
    expect(getGitNetworkArguments("ssh", ["fetch", "origin", "main"])).toEqual([
      "-c",
      "core.sshCommand=ssh -o BatchMode=yes -o ConnectTimeout=10",
      "fetch",
      "origin",
      "main",
    ]);
  });

  it("rejects HTTPS authentication without the workflow scope", async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce({
        exitCode: 0,
        failed: false,
        stderr: "",
        stdout: "gh version 2.82.0\n",
      })
      .mockResolvedValueOnce({
        exitCode: 0,
        failed: false,
        stderr: "",
        stdout: JSON.stringify({
          hosts: {
            "github.com": [{ active: true, scopes: ["repo"] }],
          },
        }),
      });

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow("missing the `workflow` scope");
  });

  it("accepts HTTPS authentication with the workflow scope", async () => {
    const runner = vi
      .fn()
      .mockResolvedValueOnce({
        exitCode: 0,
        failed: false,
        stderr: "",
        stdout: "gh version 2.82.0\n",
      })
      .mockResolvedValueOnce({
        exitCode: 0,
        failed: false,
        stderr: "",
        stdout: JSON.stringify({
          hosts: {
            "github.com": [{ active: true, scopes: ["workflow", "repo"] }],
          },
        }),
      });

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).resolves.toBeUndefined();
  });

  it("rejects an SSH preflight unless ls-remote exits 0 or 2", async () => {
    const runner = vi.fn().mockResolvedValue({
      exitCode: 128,
      failed: true,
      stderr: "Host key verification failed",
      stdout: "",
    });

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "ssh", runner),
    ).rejects.toThrow("SSH authentication preflight failed");
  });

  it("rejects GitHub CLI 2.81.0 for the HTTPS workflow scope preflight", async () => {
    const runner = vi.fn().mockResolvedValue({
      exitCode: 0,
      failed: false,
      stderr: "",
      stdout: "gh version 2.81.0\n",
    });

    await expect(
      preflightGitHubAuthentication("pagopa", "dx", "https", runner),
    ).rejects.toThrow("greater than 2.81.0");
  });

  it("throws when a network git command fails", async () => {
    const runner = vi.fn().mockResolvedValue({
      exitCode: 128,
      failed: true,
      stderr: "authentication failed",
      stdout: "",
    });

    await expect(
      runGitNetworkCommand("https", ["push", "-u", "origin", "main"], runner),
    ).rejects.toThrow("Git network command failed");
  });
});
