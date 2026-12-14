import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = join(import.meta.dirname, "../../..");

const readRepoFile = (path: string) => readFile(join(repoRoot, path), "utf8");

describe("release-azure-staticapp-v1 workflow", () => {
  const originGuard =
    "github.event.pull_request.head.repo.full_name == github.repository";

  it("requires an internal pull request in credential-bearing jobs", async () => {
    const workflow = await readRepoFile(
      ".github/workflows/release-azure-staticapp-v1.yaml",
    );
    const conditions = [...workflow.matchAll(/^ {4}if: (.+)$/gm)].map(
      (match) => match[1] ?? "",
    );

    expect(conditions).toHaveLength(2);
    const [build, deploy] = conditions;
    expect(build).toContain(originGuard);
    expect(build).toContain("startsWith(github.event_name, 'pull_request')");
    expect(build).toContain("github.event.action != 'closed'");
    expect(deploy).toContain(originGuard);
    expect(deploy).toContain("startsWith(github.event_name, 'pull_request')");
    expect(deploy).toContain("needs.build.result == 'success'");
  });

  it("keeps the API key inside the deploy action", async () => {
    const workflow = await readRepoFile(
      ".github/workflows/release-azure-staticapp-v1.yaml",
    );
    const action = await readRepoFile(
      "actions/static-web-app-deploy/action.yaml",
    );

    expect(workflow).not.toContain("steps.find_api_key.outputs.api_key");
    expect(action).not.toMatch(/^outputs:/m);
    expect(action.match(/steps\.find_api_key\.outputs\.api_key/g)).toHaveLength(
      1,
    );
    expect(action).toMatch(
      /uses: Azure\/static-web-apps-deploy@[\s\S]*azure_static_web_apps_api_token: \$\{\{ steps\.find_api_key\.outputs\.api_key \}\}/,
    );
  });
});
