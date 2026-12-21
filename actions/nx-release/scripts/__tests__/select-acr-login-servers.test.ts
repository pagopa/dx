import { describe, expect, it } from "vitest";

import {
  readImageName,
  selectAcrLoginServers,
} from "../select-acr-login-servers.js";

describe("readImageName", () => {
  it("reads the resolved docker:push imageName", () => {
    expect(
      readImageName({
        targets: {
          "docker:push": {
            options: {
              imageName: "payments-abc123.azurecr.io/io-denunce/sdi-ca",
            },
          },
        },
      }),
    ).toBe("payments-abc123.azurecr.io/io-denunce/sdi-ca");
  });

  it("returns undefined for projects without docker:push", () => {
    expect(readImageName({ targets: { build: {} } })).toBeUndefined();
  });
});

describe("selectAcrLoginServers", () => {
  it("returns distinct ACR hosts and ignores GHCR and npm publishers", () => {
    expect(
      selectAcrLoginServers([
        "payments-abc123.azurecr.io/io-denunce/sdi-ca",
        "ghcr.io/pagopa/web",
        undefined,
        "payments-abc123.azurecr.io/io-denunce/worker",
        "shared.azurecr.io/tools/cli",
      ]),
    ).toEqual(["payments-abc123.azurecr.io", "shared.azurecr.io"]);
  });

  it("returns no hosts for GHCR-only selections", () => {
    expect(selectAcrLoginServers(["ghcr.io/pagopa/web"])).toEqual([]);
  });

  it("rejects malformed ACR hosts", () => {
    expect(() =>
      selectAcrLoginServers(["Payments.azurecr.io/io-denunce/sdi-ca"]),
    ).toThrow("Invalid ACR login server");
  });
});
