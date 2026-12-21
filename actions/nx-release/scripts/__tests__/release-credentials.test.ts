/** Checks how release credentials are wired into the workflow and action steps. */
import { load } from "js-yaml";
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { z } from "zod/v4";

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
