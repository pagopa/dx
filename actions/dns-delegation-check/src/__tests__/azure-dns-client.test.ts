/**
 * @fileoverview Tests for the Azure CLI adapter that reads DNS zones and NS
 * record sets through a subprocess.
 */

import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { createAzureDnsClient } from "../azure-dns-client.js";
import { withTempDirectory } from "./test-helpers.js";

describe("azure dns cli client", () => {
  it("reads zones and NS record sets from the az CLI JSON output", async () => {
    await withTempDirectory(async (temp) => {
      const argsLog = temp.path("args.log");
      const zonesFile = await temp.writeFile(
        "zones.json",
        '[{"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01","NameServers":["ns1-01.azure-dns.com."]},{"name":"other.example","resourceGroup":"other-rg","nameServers":["ns1-02.azure-dns.com."]}]',
      );
      const recordSetsFile = await temp.writeFile(
        "record-sets.json",
        '[{"name":"dev","NSRecords":[{"nsdname":"ns1-05.azure-dns.com."}]},{"name":"uat","nsRecords":["ns1-01.azure-dns.com."]}]',
      );
      const fakeAz = await temp.writeExecutable(
        "az",
        `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$@" >> '${argsLog}'
if [[ "$3" == "zone" ]]; then
  cat '${zonesFile}'
elif [[ "$3" == "record-set" ]]; then
  cat '${recordSetsFile}'
else
  echo "unexpected arguments" >&2
  exit 2
fi
`,
      );
      const client = createAzureDnsClient({ executable: fakeAz });

      const zones = await client.listZones();
      const recordSets = await client.listNameServerRecordSets(
        "dx.pagopa.it",
        "dx-p-itn-network-rg-01",
      );

      expect(zones).toEqual([
        {
          name: "dx.pagopa.it",
          nameServers: ["ns1-01.azure-dns.com."],
          resourceGroup: "dx-p-itn-network-rg-01",
        },
        {
          name: "other.example",
          nameServers: ["ns1-02.azure-dns.com."],
          resourceGroup: "other-rg",
        },
      ]);
      expect(recordSets).toEqual([
        { name: "dev", nameServers: ["ns1-05.azure-dns.com."] },
        { name: "uat", nameServers: ["ns1-01.azure-dns.com."] },
      ]);
      await expect(readFile(argsLog, "utf8")).resolves.toBe(
        [
          "network",
          "dns",
          "zone",
          "list",
          "-o",
          "json",
          "network",
          "dns",
          "record-set",
          "ns",
          "list",
          "--zone-name",
          "dx.pagopa.it",
          "--resource-group",
          "dx-p-itn-network-rg-01",
          "-o",
          "json",
          "",
        ].join("\n"),
      );
    });
  });

  it("fails with the original process error as cause when az exits non-zero", async () => {
    await withTempDirectory(async (temp) => {
      const fakeAz = await temp.writeExecutable(
        "az",
        `#!/usr/bin/env bash
echo "Please run az login" >&2
exit 1
`,
      );
      const client = createAzureDnsClient({ executable: fakeAz });

      const outcome = client.listZones();

      await expect(outcome).rejects.toThrow("Failed to run");
      await expect(outcome).rejects.toMatchObject({
        cause: expect.any(Error),
      });
    });
  });

  it("fails with a validation error as cause when az returns an unexpected JSON shape", async () => {
    await withTempDirectory(async (temp) => {
      const fakeAz = await temp.writeExecutable(
        "az",
        `#!/usr/bin/env bash
echo '{"not":"an array"}'
`,
      );
      const client = createAzureDnsClient({ executable: fakeAz });

      const outcome = client.listZones();

      await expect(outcome).rejects.toThrow("Unexpected JSON returned");
      await expect(outcome).rejects.toMatchObject({
        cause: expect.any(Error),
      });
    });
  });

  it("fails when az does not return valid JSON", async () => {
    await withTempDirectory(async (temp) => {
      const fakeAz = await temp.writeExecutable(
        "az",
        `#!/usr/bin/env bash
echo "not-json"
`,
      );
      const client = createAzureDnsClient({ executable: fakeAz });

      const outcome = client.listNameServerRecordSets(
        "dx.pagopa.it",
        "dx-p-itn-network-rg-01",
      );

      await expect(outcome).rejects.toThrow("Invalid JSON returned");
      await expect(outcome).rejects.toMatchObject({
        cause: expect.any(Error),
      });
    });
  });
});
