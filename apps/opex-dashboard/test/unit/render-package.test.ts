import { describe, expect, it } from "vitest";

import { parseConfigContent } from "@/core/config/loader.js";
import { renderAzureDashboardPackage } from "@/render-package.js";

const validFlatConfigYaml = (extraTerraform = ""): string =>
  [
    "name: Render Test",
    "oa3_spec: test/data/io_backend_light.yaml",
    "location: West Europe",
    "resource_type: app-gateway",
    "data_source: /subscriptions/sub/resourceGroups/rg/providers/Microsoft.Network/applicationGateways/gw",
    "action_groups:",
    "  - /subscriptions/sub/resourceGroups/rg/providers/microsoft.insights/actionGroups/ag",
    "terraform:",
    "  prefix: io",
    '  env_short: "p"',
    extraTerraform,
  ].join("\n");

describe("renderAzureDashboardPackage", () => {
  it("renders flat Azure dashboard files in memory", async () => {
    const config = parseConfigContent(
      validFlatConfigYaml(
        [
          "  backend:",
          "    resource_group_name: rg",
          "    storage_account_name: sa",
          "    container_name: tfstate",
          "    key: dashboard.tfstate",
        ].join("\n"),
      ),
    );

    const files = await renderAzureDashboardPackage(config, {
      requireBackend: true,
    });

    expect([...files.keys()].sort()).toEqual([
      "backend.tfvars",
      "main.tf",
      "opex.tf",
      "terraform.tfvars",
      "variables.tf",
    ]);
    expect(files.get("backend.tfvars")).toContain(
      'key                  = "dashboard.tfstate"',
    );
    expect(files.get("opex.tf")).toContain(
      'resource "azurerm_portal_dashboard" "this"',
    );
  });

  it("rejects missing or empty backends when requireBackend is true", async () => {
    const missingBackend = parseConfigContent(validFlatConfigYaml());
    await expect(
      renderAzureDashboardPackage(missingBackend, { requireBackend: true }),
    ).rejects.toThrow(/terraform\.backend is required/);

    const emptyField = parseConfigContent(
      validFlatConfigYaml(
        [
          "  backend:",
          "    resource_group_name: rg",
          '    storage_account_name: "  "',
          "    container_name: tfstate",
          "    key: dashboard.tfstate",
        ].join("\n"),
      ),
    );
    await expect(
      renderAzureDashboardPackage(emptyField, { requireBackend: true }),
    ).rejects.toThrow(/storage_account_name/);
  });

  it("rejects unknown environment keys in terraform.environments", () => {
    const configWithUnknownEnv = [
      "name: Render Test",
      "oa3_spec: test/data/io_backend_light.yaml",
      "location: West Europe",
      "resource_type: app-gateway",
      "data_source: /subscriptions/sub/resourceGroups/rg/providers/Microsoft.Network/applicationGateways/gw",
      "action_groups:",
      "  - /subscriptions/sub/resourceGroups/rg/providers/microsoft.insights/actionGroups/ag",
      "terraform:",
      "  environments:",
      "    staging:",
      "      prefix: io",
      '      env_short: "s"',
    ].join("\n");

    expect(() => parseConfigContent(configWithUnknownEnv)).toThrow(
      /Invalid configuration/,
    );
  });
});
