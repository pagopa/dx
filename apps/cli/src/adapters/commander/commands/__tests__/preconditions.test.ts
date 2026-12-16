import { ExecaError } from "execa";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CommandPresenter } from "../../../../domain/command-presenter.js";

const mocks = vi.hoisted(() => ({
  assertGitHubPackagesRegistryLogin: vi.fn(),
  tf$: vi.fn(async (...args: [TemplateStringsArray, ...unknown[]]) => {
    void args;
    return { stdout: '{"user":{"name":"test@example.com"}}' };
  }),
}));

vi.mock("../../../execa/terraform.js", () => ({ tf$: mocks.tf$ }));
vi.mock("../../../github/packages.js", () => ({
  assertGitHubPackagesRegistryLogin: mocks.assertGitHubPackagesRegistryLogin,
}));

import {
  runAddEnvironmentPreconditions,
  runInitPreconditions,
} from "../init.js";

// A pass-through presenter runs each tracked step without rendering output, so
// the tests focus on the underlying CLI command sequence.
const presenter: CommandPresenter = {
  reportError: () => undefined,
  reportResult: () => undefined,
  trackStep: <T>(_name: string, task: () => Promise<T>): Promise<T> => task(),
};

const calledCommands = () =>
  mocks.tf$.mock.calls.map(([strings, ...values]) =>
    strings.reduce(
      (command, part, index) => command + part + String(values[index] ?? ""),
      "",
    ),
  );

describe("init preconditions", () => {
  beforeEach(() => {
    vi.stubEnv("MISE_SHELL", "zsh");
    mocks.assertGitHubPackagesRegistryLogin.mockReset();
    mocks.assertGitHubPackagesRegistryLogin.mockResolvedValue(undefined);
    mocks.tf$.mockReset();
    mocks.tf$.mockResolvedValue({
      stdout: '{"user":{"name":"test@example.com"}}',
    });
  });

  it("runInitPreconditions does not require Azure login", async () => {
    const result = await runInitPreconditions(presenter);

    expect(result.isOk()).toBe(true);
    expect(mocks.assertGitHubPackagesRegistryLogin).toHaveBeenCalledTimes(1);
    expect(calledCommands()).toEqual(["pnpm --version", "mise --version"]);
  });

  it("checks the GitHub Packages registry login before the local tools", async () => {
    const packagesError = new Error(
      "You are not logged in to GitHub Packages.",
    );
    mocks.assertGitHubPackagesRegistryLogin.mockRejectedValueOnce(
      packagesError,
    );

    const result = await runInitPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    // The probe message is surfaced as-is, so the user gets the actionable
    // guidance without --verbose.
    expect(result._unsafeUnwrapErr()).toBe(packagesError);
    expect(calledCommands()).toEqual(["pnpm --version"]);
  });

  it("fails when mise is installed but not activated", async () => {
    vi.stubEnv("MISE_SHELL", "");

    const result = await runInitPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr().message).toContain("not activated");
  });

  it("returns mise installation guidance when mise is unavailable", async () => {
    const miseError = new Error("mise is not installed");
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "12.0.0" })
      .mockRejectedValueOnce(miseError);

    const result = await runInitPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toBe(
      "Please install mise before running this command. See https://dx.pagopa.it/docs/dx-cli/requirements#installing-mise",
    );
    expect(error.cause).toBe(miseError);
    expect(calledCommands()).toEqual(["pnpm --version", "mise --version"]);
  });

  it("returns pnpm installation guidance when pnpm is unavailable", async () => {
    const pnpmError = new Error("pnpm is not installed");
    mocks.tf$.mockRejectedValueOnce(pnpmError);

    const result = await runInitPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toContain("Please install pnpm");
    expect(error.cause).toBe(pnpmError);
    expect(mocks.assertGitHubPackagesRegistryLogin).not.toHaveBeenCalled();
    expect(calledCommands()).toEqual(["pnpm --version"]);
  });

  it("runAddEnvironmentPreconditions requires Azure login", async () => {
    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isOk()).toBe(true);
    // Only `dx init` installs the DX packages from GitHub Packages.
    expect(mocks.assertGitHubPackagesRegistryLogin).not.toHaveBeenCalled();
    expect(calledCommands()).toEqual([
      "mise --version",
      "terraform -version",
      "az account show",
      "az group list",
    ]);
  });

  it("returns Azure login guidance when the account check fails", async () => {
    const accountError = new ExecaError();
    accountError.shortMessage =
      "ERROR: Please run 'az login' to setup account.";
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "mise 2026.1.0" })
      .mockResolvedValueOnce({ stdout: "Terraform v1.9.0" })
      .mockRejectedValueOnce(accountError);

    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toBe(
      "Please log in to Azure CLI using `az login` before running this command.",
    );
    expect(error.cause).toBe(accountError);
    expect(calledCommands()).toEqual([
      "mise --version",
      "terraform -version",
      "az account show",
    ]);
  });

  it("returns the Azure access error when listing resource groups fails", async () => {
    const groupListError = new ExecaError();
    groupListError.shortMessage =
      "ERROR: The client does not have authorization to perform action 'Microsoft.Resources/subscriptions/resourcegroups/read'.";
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "mise 2026.1.0" })
      .mockResolvedValueOnce({ stdout: "Terraform v1.9.0" })
      .mockResolvedValueOnce({ stdout: '{"user":{"name":"test@example.com"}}' })
      .mockRejectedValueOnce(groupListError);

    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toBe(groupListError.shortMessage);
    expect(error.message).not.toContain("az login");
    expect(error.cause).toBe(groupListError);
    expect(calledCommands()).toEqual([
      "mise --version",
      "terraform -version",
      "az account show",
      "az group list",
    ]);
  });

  it("returns an explicit error when Azure account JSON is invalid", async () => {
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "mise 2026.1.0" })
      .mockResolvedValueOnce({ stdout: "Terraform v1.9.0" })
      .mockResolvedValueOnce({ stdout: "{not-json" })
      .mockResolvedValueOnce({ stdout: "[]" });

    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toBe("Azure CLI returned invalid account JSON.");
    expect(calledCommands()).toEqual([
      "mise --version",
      "terraform -version",
      "az account show",
      "az group list",
    ]);
  });

  it("returns an explicit error when Azure account payload is unexpected", async () => {
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "mise 2026.1.0" })
      .mockResolvedValueOnce({ stdout: "Terraform v1.9.0" })
      .mockResolvedValueOnce({ stdout: '{"subscription":"dev"}' })
      .mockResolvedValueOnce({ stdout: "[]" });

    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toBe(
      "Azure CLI returned an unexpected account payload.",
    );
    expect(calledCommands()).toEqual([
      "mise --version",
      "terraform -version",
      "az account show",
      "az group list",
    ]);
  });

  it("returns Terraform installation guidance when Terraform is unavailable", async () => {
    const terraformError = new Error("terraform not found");
    mocks.tf$
      .mockResolvedValueOnce({ stdout: "mise 2026.1.0" })
      .mockRejectedValueOnce(terraformError);

    const result = await runAddEnvironmentPreconditions(presenter);

    expect(result.isErr()).toBe(true);
    const error = result._unsafeUnwrapErr();
    expect(error.message).toContain("Please install Terraform");
    expect(error.cause).toBe(terraformError);
    expect(calledCommands()).toEqual(["mise --version", "terraform -version"]);
  });
});
