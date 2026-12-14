import { execFile } from "node:child_process";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const run = promisify(execFile);
const actionDir = join(import.meta.dirname, "..");
const repoRoot = join(actionDir, "../..");

const readRepoFile = (path: string) => readFile(join(repoRoot, path), "utf8");

describe("find-api-key.sh", () => {
  let dir: string;

  const findApiKey = async (azResponse: string, failAzure = false) => {
    await writeFile(join(dir, "azure-response.json"), azResponse);
    await writeFile(join(dir, "github-output"), "");
    return run("bash", [join(actionDir, "find-api-key.sh")], {
      env: {
        ...process.env,
        AZ_ARGS: join(dir, "az-args"),
        AZ_RESPONSE: join(dir, "azure-response.json"),
        AZURE_CORE_OUTPUT: "none",
        FAIL_AZURE: String(failAzure),
        GITHUB_OUTPUT: join(dir, "github-output"),
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        RESOURCE_GROUP_NAME: "test-rg",
        STATIC_WEB_APP_NAME: "test-app",
      },
    });
  };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "swa-deploy-"));
    await run("mkdir", [join(dir, "bin")]);
    const az = join(dir, "bin", "az");
    await writeFile(
      az,
      `#!/usr/bin/env bash
if [[ "$FAIL_AZURE" == "true" ]]; then
  echo "Azure CLI failed" >&2
  exit 1
fi
printf '%s\\n' "$@" > "$AZ_ARGS"
cat "$AZ_RESPONSE"
`,
    );
    await chmod(az, 0o755);
  });

  afterEach(() => rm(dir, { force: true, recursive: true }));

  it("masks the key and exposes it as a step output", async () => {
    const { stdout } = await findApiKey(
      JSON.stringify({ properties: { apiKey: "test-api-key" } }),
    );

    expect(stdout.split("\n")).toContain("::add-mask::test-api-key");
    expect((await readFile(join(dir, "github-output"), "utf8")).trim()).toBe(
      "api_key=test-api-key",
    );
  });

  it("requests JSON despite the caller's Azure CLI output setting", async () => {
    await findApiKey(
      JSON.stringify({ properties: { apiKey: "test-api-key" } }),
    );

    const args = (await readFile(join(dir, "az-args"), "utf8")).split("\n");
    expect(args).toContain("--output");
    expect(args).toContain("json");
  });

  it("fails without writing an output when the key is empty", async () => {
    await expect(
      findApiKey(JSON.stringify({ properties: { apiKey: null } })),
    ).rejects.toThrow();
    await expect(readFile(join(dir, "github-output"), "utf8")).resolves.toBe(
      "",
    );
  });

  it("fails without writing an output when the Azure CLI fails", async () => {
    await expect(
      findApiKey(JSON.stringify({ properties: { apiKey: "k" } }), true),
    ).rejects.toThrow();
    await expect(readFile(join(dir, "github-output"), "utf8")).resolves.toBe(
      "",
    );
  });
});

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
