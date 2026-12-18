/**
 * Verifies pnpm is authenticated to the GitHub Packages registry used by DX.
 */
import { execa } from "execa";

export const GITHUB_PACKAGES_REGISTRY = "https://npm.pkg.github.com/";

export const GITHUB_PACKAGES_LOGIN_GUIDE_URL =
  "https://dx.pagopa.it/docs/dx-cli/requirements#configure-github-packages-access";

const GITHUB_PACKAGES_LOGIN_ERROR = [
  "GitHub Packages credentials are not configured.",
  `Create a project .npmrc using the GitHub CLI credentials as described here: ${GITHUB_PACKAGES_LOGIN_GUIDE_URL}`,
].join(" ");

export const assertGitHubPackagesRegistryLogin = async (): Promise<void> => {
  let result: Awaited<ReturnType<typeof execa>>;

  try {
    result = await execa(
      "pnpm",
      ["whoami", "--registry", GITHUB_PACKAGES_REGISTRY],
      { reject: false },
    );
  } catch (cause) {
    throw new Error(GITHUB_PACKAGES_LOGIN_ERROR, { cause });
  }

  if (result.exitCode !== 0) {
    throw new Error(GITHUB_PACKAGES_LOGIN_ERROR);
  }
};
