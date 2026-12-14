/**
 * Bootstraps the generated monorepo: locks and installs the mise toolchain,
 * initializes Nx, installs the DX Nx plugins, and formats the scaffold.
 *
 * DX packages are served by GitHub Packages and are referenced through pnpm's
 * built-in `gh:` alias. pnpm does not expand environment variables in project
 * `.npmrc` credentials, so the GitHub token resolved by the CLI is written
 * verbatim to the repository's git-ignored `.npmrc`, where every later local
 * install can reuse it. mise, Corepack and Nx run before that file exists, and
 * the raw `GH_TOKEN`/`GITHUB_TOKEN` variables are never forwarded to any
 * bootstrap command.
 */
import { $ as $_ } from "execa";
import { type NodePlopAPI } from "node-plop";
import fs from "node:fs/promises";
import path from "node:path";

import { getGitHubPAT } from "../../octokit/index.js";
import { payloadSchema } from "../generators/monorepo/prompts.js";

/** DX Nx Terraform plugin installed in generated repositories. */
export const NX_TERRAFORM_PACKAGE = "@pagopa/nx-terraform";

/** DX Nx Docker plugin installed in generated repositories. */
export const NX_DOCKER_PACKAGE = "@pagopa/nx-docker";

/** DX Nx plugin that synchronizes generated GitHub workflows. */
export const NX_DX_PACKAGE = "@pagopa/nx-dx";

/**
 * Range of the DX packages inside GitHub Packages, referenced through pnpm's
 * built-in `gh:` alias so that every other dependency keeps resolving from the
 * default registry. pnpm 12 expects the alias prefix in the version slot
 * (`<name>@gh:<range>`): the prefix-first form pnpm 11 accepted
 * (`gh:<name>`) fails with `ERR_PNPM_INVALID_DEPENDENCY_NAME`.
 */
const GITHUB_PACKAGES_RANGE = "gh:latest";

/** DX Nx Terraform plugin as a pnpm dependency specifier. */
export const NX_TERRAFORM_DEPENDENCY = `${NX_TERRAFORM_PACKAGE}@${GITHUB_PACKAGES_RANGE}`;

/** DX Nx Docker plugin as a pnpm dependency specifier. */
export const NX_DOCKER_DEPENDENCY = `${NX_DOCKER_PACKAGE}@${GITHUB_PACKAGES_RANGE}`;

/** DX Nx workflow plugin as a pnpm dependency specifier. */
export const NX_DX_DEPENDENCY = `${NX_DX_PACKAGE}@${GITHUB_PACKAGES_RANGE}`;

/**
 * Oxlint preset shipped by PagoPA DX: the generated `oxlint.config.ts` extends
 * `base` from this package.
 */
export const OXLINT_CONFIG_PACKAGE = "@pagopa/oxlint-config";

/** Oxlint preset as a pnpm dependency specifier. */
export const OXLINT_CONFIG_DEPENDENCY = `${OXLINT_CONFIG_PACKAGE}@${GITHUB_PACKAGES_RANGE}`;

/** Linter binaries: the `@nx/oxlint` plugin leaves the peer dependency optional. */
export const OXLINT_DEPENDENCY = "oxlint";

/**
 * Formatter used by `nx format:check` in generated repositories.
 */
export const OXFMT_DEPENDENCY = "oxfmt";

const buildChildEnvironment = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env)
      // If this generator is started by a npm script, it will inherit some
      // config variables that will interfere with pnpm commands.
      // We filter them out here.
      .filter(([key]) => !key.startsWith("npm_config_"))
      // Strip Node.js debugger env vars so child processes don't try to
      // attach to the VS Code debugger and hang/fail.
      .filter(([key]) => key !== "NODE_OPTIONS")
      .filter(([key]) => !key.startsWith("VSCODE_INSPECTOR"))
      // The GitHub token lives in the repository npmrc: never forward the raw
      // variables, so no bootstrap command can read the token from the
      // environment.
      .filter(([key]) => key !== "GH_TOKEN" && key !== "GITHUB_TOKEN"),
  );

/**
 * Writes the GitHub Packages token to the repository-level npmrc so local
 * installs keep working after the bootstrap. The file is covered by the
 * scaffolded `.gitignore` and is never committed.
 */
const writeRepositoryNpmrc = async (
  repositoryRoot: string,
  token: string,
): Promise<void> => {
  await fs.writeFile(
    path.join(repositoryRoot, ".npmrc"),
    `//npm.pkg.github.com/:_authToken=${token}\n`,
    { mode: 0o600 },
  );
};

export default function (plop: NodePlopAPI) {
  plop.setActionType("setupPnpm", async (data) => {
    const { repoName } = payloadSchema.parse(data);
    const cwd = path.resolve(repoName);
    const githubToken = await getGitHubPAT();

    const $ = $_({
      cwd,
      env: buildChildEnvironment(),
      extendEnv: false, // Don't include process.env variables
    });

    // mise, Corepack and Nx only reach public registries: they run before the
    // token-bearing npmrc exists.

    // A freshly generated mise.toml is new to mise's trust store, and `mise
    // lock` (unlike `mise install`/`mise exec`) refuses to load an untrusted
    // config.
    await $`mise trust`;
    // Pin pnpm in package.json before locking so mise resolves it through the
    // idiomatic version file and records it in mise.lock.
    await $`mise exec -- corepack use pnpm@12`;
    await $`mise lock`;
    await $`mise install`;
    await $`mise exec -- npx --yes nx@latest init --interactive=false --aiAgents=copilot`;

    // GitHub Packages is reached only by the dependency commands: the token is
    // written right before them and stays in the git-ignored npmrc for the
    // next local installs.
    if (githubToken) {
      await writeRepositoryNpmrc(cwd, githubToken);
    }

    try {
      await $`mise exec -- pnpm -w add -D @nx/js @nx/oxlint @nx/vitest ${OXLINT_DEPENDENCY} ${OXFMT_DEPENDENCY} ${NX_TERRAFORM_DEPENDENCY} ${NX_DOCKER_DEPENDENCY} ${NX_DX_DEPENDENCY} ${OXLINT_CONFIG_DEPENDENCY}`;
    } catch (cause) {
      throw new Error(
        [
          `Failed to install the workspace dependencies (${NX_TERRAFORM_PACKAGE}, ${NX_DOCKER_PACKAGE}, ${NX_DX_PACKAGE}, ${OXLINT_CONFIG_PACKAGE}).`,
          "The DX Nx plugins are served by GitHub Packages: make sure the GitHub token used by the CLI has the read:packages scope.",
          "Run `gh auth refresh --scopes read:packages` (or set GITHUB_TOKEN to a personal access token that includes read:packages) and try again.",
        ].join(" "),
        { cause },
      );
    }
    await $`mise exec -- pnpm install`;

    // Format the whole scaffold in a single pass, once every file is on disk:
    // the workspace formatter (oxfmt) runs through `nx format:write`, and the
    // Nx Terraform plugin formats `infra/repository` through its `fmt` target.
    await $`mise exec -- pnpm exec nx format:write --all`;
    await $`mise exec -- pnpm exec nx run-many -t fmt`;
    return "Monorepo bootstrapped";
  });
}
