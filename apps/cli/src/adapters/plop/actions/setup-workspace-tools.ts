/**
 * Bootstraps the generated monorepo: pins and installs the mise toolchain and
 * installs the Node dependencies, including the DX Nx plugins.
 *
 * DX packages are served by GitHub Packages and are referenced through pnpm's
 * built-in `gh:` alias. The GitHub token is persisted in a local, git-ignored
 * `.npmrc` for package installation.
 */
import { $ as $_ } from "execa";
import { type NodePlopAPI } from "node-plop";
import fs from "node:fs/promises";
import path from "node:path";

import { getGitHubPAT } from "../../octokit/index.js";
import { payloadSchema } from "../generators/monorepo/prompts.js";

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
      // Never forward the raw GitHub token variables to the bootstrap commands.
      .filter(([key]) => key !== "GH_TOKEN" && key !== "GITHUB_TOKEN"),
  );

export default function (plop: NodePlopAPI) {
  plop.setActionType("setupWorkspaceTools", async (data) => {
    const { repoName } = payloadSchema.parse(data);
    const cwd = path.resolve(repoName);

    const $ = $_({
      cwd,
      env: buildChildEnvironment(),
      extendEnv: false, // Don't include process.env variables
    });

    await $`mise trust`;

    // Dependencies are installed through their package manager (mise, pnpm)
    // instead of being hardcoded in template files such as mise.toml or
    // package.json, so they conform to package policies such as the minimum
    // release age.
    const miseTools = [
      "node@26",
      "pnpm@12",
      "terraform@1",
      "tflint",
      "terraform-docs",
      "trivy",
    ];
    await $`mise use ${miseTools}`;

    const githubToken = await getGitHubPAT();
    if (!githubToken) {
      throw new Error("A GitHub token is required to install DX packages.");
    }
    // Keep the registry credential local to the generated repository.
    await fs.writeFile(
      path.join(cwd, ".npmrc"),
      `//npm.pkg.github.com/:_authToken=${githubToken}\n`,
      { mode: 0o600 },
    );

    const nodePackages = [
      "nx",
      "@nx/js",
      "@nx/vitest",
      "oxlint",
      "@nx/oxlint",
      "@pagopa/oxlint-config@gh:latest",
      "@pagopa/nx-dx@gh:latest",
      "@pagopa/nx-terraform@gh:latest",
      "@pagopa/nx-docker@gh:latest",
      "oxfmt",
    ];
    await $`mise exec -- pnpm add -w ${nodePackages}`;

    await $`mise deps`;

    return "Workspace dependencies installed";
  });
}
