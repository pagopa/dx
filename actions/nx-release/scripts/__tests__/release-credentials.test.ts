/** Check the release steps with synthetic Nx projects, without contacting GitHub. */
import { load } from "js-yaml";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { z } from "zod/v4";

const exec = promisify(execFile);
const action = new URL("../../", import.meta.url);
const yaml = async (path: string) =>
  load(await readFile(new URL(path, action), "utf8"));
const steps = z.array(
  z.looseObject({ id: z.string().optional(), run: z.string().optional() }),
);
const { runs } = z
  .object({ runs: z.object({ steps }) })
  .parse(await yaml("action.yaml"));

it("keeps the key out of Nx and only requests contents write for selected repositories", async () => {
  const workflow = await yaml("../../.github/workflows/release-v2.yaml");
  const { jobs } = z
    .object({ jobs: z.object({ release: z.object({ steps }) }) })
    .parse(workflow);
  expect(
    JSON.stringify(jobs.release.steps.map((step) => step.env)),
  ).not.toMatch(/app-private-key|GH_APP_KEY/);
  const mint = runs.steps.find((step) => step.id === "terraform-token");
  expect(mint?.if).toBe("steps.publish.outputs.repositories != ''");
  expect(mint?.with).toEqual({
    "client-id": "${{ inputs.app-client-id }}",
    owner: "${{ steps.publish.outputs.owner }}",
    "permission-contents": "write",
    "private-key": "${{ inputs.app-private-key }}",
    repositories: "${{ steps.publish.outputs.repositories }}",
  });
  expect(
    JSON.stringify(runs.steps.filter((step) => step !== mint)),
  ).not.toContain("app-private-key");
  const tokenUsers = runs.steps.filter((step) =>
    JSON.stringify(step).includes("terraform-token.outputs.token"),
  );
  expect(tokenUsers).toHaveLength(1);
  expect(tokenUsers[0].run).toContain("nx release publish");
});

const moduleNode = (
  root: string,
  githubOwner = "org",
  useGitHubAppAuthentication = true,
  configuration?: { projectRoot: string },
) => ({
  data: {
    root,
    targets: {
      "nx-release-publish": {
        executor: "@pagopa/nx-terraform:publish",
        options: {
          githubOwner,
          projectRoot: "{projectRoot}",
          provider: "aws",
          useGitHubAppAuthentication,
        },
        ...(configuration && {
          configurations: { release: configuration },
          defaultConfiguration: "release",
        }),
      },
    },
  },
});
const nodes = {
  core: moduleNode("modules/core_mod"),
  legacy: moduleNode("modules/legacy", "other", false),
  npm: {
    data: {
      targets: { "nx-release-publish": { executor: "@nx/js:release-publish" } },
    },
  },
  other: moduleNode("modules/other", "other"),
  web: moduleNode("modules/web", "org", true, {
    projectRoot: "modules\\web_override\\",
  }),
};

async function build(selected: string) {
  const script = runs.steps.find((step) => step.id === "publish")?.run;
  if (!script) throw new Error("Missing release build step");
  const { stdout } = await exec(
    "bash",
    [
      "-c",
      `
    set -e
    GITHUB_OUTPUT=$(mktemp)
    trap 'rm -f "$GITHUB_OUTPUT"' EXIT
    node() { echo "$SELECTED"; }
    npx() {
      if [[ "$2" == graph ]]; then
        echo "Nx plugin warning"
        [[ "$3" == --file=*.json ]]
        printf '%s' "$GRAPH" > "\${3#--file=}"
      else
        [[ "$2" == run-many ]]
      fi
    }
    (${script}) >/dev/null
    cat "$GITHUB_OUTPUT"`,
    ],
    {
      env: {
        ACTION_PATH: fileURLToPath(action),
        GRAPH: JSON.stringify({ graph: { nodes } }),
        PATH: process.env.PATH,
        RELEASE_MODE: "publish-all",
        SELECTED: selected,
        USE_APP: "true",
      },
    },
  );
  return stdout;
}

it.each([
  ["npm", ""],
  ["core,legacy", "owner=org\nrepositories=terraform-aws-core-mod\n"],
  [
    "core,web,npm",
    "owner=org\nrepositories=terraform-aws-core-mod,terraform-aws-web-override\n",
  ],
])("limits the token request for %s", async (projects, scope) => {
  await expect(build(projects)).resolves.toBe(
    `projects=${projects}\n${scope}published=true\n`,
  );
});

it("rejects a release spanning multiple installations", async () => {
  await expect(build("core,other")).rejects.toThrow(
    "must share one GitHub owner",
  );
});
