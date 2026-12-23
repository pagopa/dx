import { describe, expect, it } from "vitest";

import {
  readImageName,
  selectAcrLoginServers,
} from "../select-acr-login-servers.js";

describe("readImageName", () => {
  const publisher = (imageName: string) => ({
    executor: "@pagopa/nx-docker:release-publish",
    options: { imageName },
  });

  it("reads the imageName of the @pagopa/nx-docker release publisher", () => {
    expect(
      readImageName({
        targets: {
          "nx-release-publish": publisher(
            "payments-abc123.azurecr.io/pagopa/io-denunce/sdi-ca",
          ),
        },
      }),
    ).toBe("payments-abc123.azurecr.io/pagopa/io-denunce/sdi-ca");
  });

  it("ignores docker:push on projects published by another executor", () => {
    expect(
      readImageName({
        targets: {
          "docker:push": {
            options: { imageName: "payments-abc123.azurecr.io/pagopa/cli" },
          },
          "nx-release-publish": { executor: "@nx/js:release-publish" },
        },
      }),
    ).toBeUndefined();
  });

  it("ignores hand-written targets without imageName", () => {
    expect(
      readImageName({
        targets: {
          "docker:push": { executor: "nx:run-commands", options: {} },
          "nx-release-publish": {
            executor: "@pagopa/nx-docker:release-publish",
            options: { command: "true" },
          },
        },
      }),
    ).toBeUndefined();
  });
});

describe("selectAcrLoginServers", () => {
  it("returns distinct ACR hosts and ignores GHCR and npm publishers", () => {
    expect(
      selectAcrLoginServers([
        "payments-abc123.azurecr.io/pagopa/io-denunce/sdi-ca",
        "ghcr.io/pagopa/web",
        undefined,
        "payments-abc123.azurecr.io/pagopa/io-denunce/worker",
        "shared.azurecr.io/tools/cli",
      ]),
    ).toEqual(["payments-abc123.azurecr.io", "shared.azurecr.io"]);
  });

  it("returns no hosts for GHCR-only selections", () => {
    expect(selectAcrLoginServers(["ghcr.io/pagopa/web"])).toEqual([]);
  });

  it("rejects malformed ACR hosts", () => {
    expect(() =>
      selectAcrLoginServers(["Payments.azurecr.io/pagopa/io-denunce/sdi-ca"]),
    ).toThrow("Invalid ACR login server");
  });
});
