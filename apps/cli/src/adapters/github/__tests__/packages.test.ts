/**
 * Verifies the GitHub Packages registry login pre-flight used by `dx init`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  execa: vi.fn(),
}));

vi.mock("execa", () => ({
  execa: mocks.execa,
}));

import {
  assertGitHubPackagesRegistryLogin,
  GITHUB_PACKAGES_LOGIN_GUIDE_URL,
  GITHUB_PACKAGES_REGISTRY,
} from "../packages.js";

const captureError = async (promise: Promise<void>): Promise<Error> =>
  promise.then(
    () => {
      throw new Error("Expected the registry login check to reject");
    },
    (cause: unknown) => {
      if (cause instanceof Error) {
        return cause;
      }

      throw new Error(`Expected an Error, received ${String(cause)}`);
    },
  );

describe("assertGitHubPackagesRegistryLogin", () => {
  beforeEach(() => {
    mocks.execa.mockReset();
    mocks.execa.mockResolvedValue({ exitCode: 0 });
  });

  it("runs pnpm whoami against the GitHub Packages registry", async () => {
    await expect(assertGitHubPackagesRegistryLogin()).resolves.toBeUndefined();

    expect(mocks.execa).toHaveBeenCalledWith(
      "pnpm",
      ["whoami", "--registry", GITHUB_PACKAGES_REGISTRY],
      { reject: false },
    );
  });

  it("asks the user to log in when pnpm whoami exits unsuccessfully", async () => {
    mocks.execa.mockResolvedValue({ exitCode: 1 });

    const error = await captureError(assertGitHubPackagesRegistryLogin());

    expect(error.message).toContain(
      `pnpm login --registry ${GITHUB_PACKAGES_REGISTRY}`,
    );
    expect(error.message).toContain(GITHUB_PACKAGES_LOGIN_GUIDE_URL);
  });

  it("preserves the cause when pnpm cannot be started", async () => {
    const spawnError = new Error("pnpm was not found");
    mocks.execa.mockRejectedValue(spawnError);

    const error = await captureError(assertGitHubPackagesRegistryLogin());

    expect(error.message).toContain(
      "You are not logged in to GitHub Packages.",
    );
    expect(error.cause).toBe(spawnError);
  });
});
