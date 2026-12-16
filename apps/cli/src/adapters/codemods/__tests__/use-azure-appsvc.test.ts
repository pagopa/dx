import { describe, expect, it } from "vitest";

import { migrateWorkflow } from "../use-azure-appsvc.js";

describe("migrateWorkflow", () => {
  const sha = "testsha";
  const migrate = migrateWorkflow(sha);

  it("does not add the deprecated approval input for web_app_deploy", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/web_app_deploy.yaml@main
    with:
      web_app_name: my-app
      use_staging_slot: true
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).not.toContain("disable_auto_staging_deploy:");
  });

  it("does not add the deprecated approval input for function_app_deploy", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/function_app_deploy.yaml@main
    with:
      function_app_name: my-func
      use_staging_slot: true
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).not.toContain("disable_auto_staging_deploy:");
  });

  it("removes auto_deploy_to_staging when migrating web_app_deploy", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/web_app_deploy.yaml@main
    with:
      web_app_name: my-app
      auto_deploy_to_staging: true
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).not.toContain("auto_deploy_to_staging:");
  });

  it("renames function_app_name to web_app_name", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/function_app_deploy.yaml@main
    with:
      function_app_name: my-func
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).toContain("web_app_name: my-func");
    expect(output).not.toContain("function_app_name:");
  });

  it("removes use_staging_slot", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/web_app_deploy.yaml@main
    with:
      web_app_name: my-app
      use_staging_slot: true
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).not.toContain("use_staging_slot:");
  });

  it("updates uses to release-azure-appsvc.yaml@sha", () => {
    const input = `
jobs:
  deploy:
    uses: pagopa/dx/.github/workflows/web_app_deploy.yaml@main
    with:
      web_app_name: my-app
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).toContain(
      `uses: pagopa/dx/.github/workflows/release-azure-appsvc-v1.yaml@${sha}`,
    );
  });

  it("does not change unrelated workflows", () => {
    const input = `
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@9c091bb21b7c1c1d1991bb908d89e4e9dddfe3e0 # v7.0.0
`;
    const output = migrate(input, "workflow.yaml");
    expect(output).toBe(input);
  });
});
