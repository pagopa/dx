/**
 * @fileoverview Tests for the Azure CLI adapter that reads DNS zones and NS
 * record sets through a subprocess.
 */

import { describe, expect, it } from "vitest";

import { createAzureDnsClient } from "../azure-dns-client.js";

const LIST_ZONES_COMMAND = "network dns zone list -o json";
const LIST_RECORD_SETS_COMMAND =
  "network dns record-set ns list --zone-name dx.pagopa.it --resource-group dx-p-itn-network-rg-01 -o json";

describe("azure dns cli client", () => {
  it("reads zones and NS record sets from the az CLI JSON output", async () => {
    const calls: string[] = [];
    const client = createAzureDnsClient({
      run: async (args) => {
        const command = args.join(" ");
        calls.push(command);
        if (command === LIST_ZONES_COMMAND) {
          return '[{"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01","NameServers":["ns1-01.azure-dns.com."]},{"name":"other.example","resourceGroup":"other-rg","nameServers":["ns1-02.azure-dns.com."]}]';
        }
        if (command === LIST_RECORD_SETS_COMMAND) {
          return '[{"name":"dev","NSRecords":[{"nsdname":"ns1-05.azure-dns.com."}]},{"name":"uat","nsRecords":["ns1-01.azure-dns.com."]}]';
        }
        throw new Error(`unexpected az invocation: ${command}`);
      },
    });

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
    expect(calls).toEqual([LIST_ZONES_COMMAND, LIST_RECORD_SETS_COMMAND]);
  });

  it("uses the populated alternate key when the primary name server list is empty", async () => {
    const client = createAzureDnsClient({
      run: async (args) => {
        const command = args.join(" ");
        if (command === LIST_ZONES_COMMAND) {
          return '[{"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01","nameServers":[],"NameServers":["ns1-01.azure-dns.com."]}]';
        }
        if (command === LIST_RECORD_SETS_COMMAND) {
          return '[{"name":"dev","NSRecords":[],"nsRecords":["ns1-05.azure-dns.com."]}]';
        }
        throw new Error(`unexpected az invocation: ${command}`);
      },
    });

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
    ]);
    expect(recordSets).toEqual([
      { name: "dev", nameServers: ["ns1-05.azure-dns.com."] },
    ]);
  });

  it("accepts an explicitly empty name server array", async () => {
    const client = createAzureDnsClient({
      run: async (args) => {
        const command = args.join(" ");
        if (command === LIST_ZONES_COMMAND) {
          return '[{"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01","nameServers":[]}]';
        }
        if (command === LIST_RECORD_SETS_COMMAND) {
          return '[{"name":"dev","NSRecords":[]}]';
        }
        throw new Error(`unexpected az invocation: ${command}`);
      },
    });

    const zones = await client.listZones();
    const recordSets = await client.listNameServerRecordSets(
      "dx.pagopa.it",
      "dx-p-itn-network-rg-01",
    );

    expect(zones).toEqual([
      {
        name: "dx.pagopa.it",
        nameServers: [],
        resourceGroup: "dx-p-itn-network-rg-01",
      },
    ]);
    expect(recordSets).toEqual([{ name: "dev", nameServers: [] }]);
  });

  it.each([
    {
      caseName: "a zone missing resourceGroup",
      command: LIST_ZONES_COMMAND,
      payload:
        '[{"name":"dx.pagopa.it","nameServers":["ns1-01.azure-dns.com."]}]',
    },
    {
      caseName: "a zone missing both name server fields",
      command: LIST_ZONES_COMMAND,
      payload:
        '[{"name":"dx.pagopa.it","resourceGroup":"dx-p-itn-network-rg-01"}]',
    },
    {
      caseName: "a record set missing both NS record fields",
      command: LIST_RECORD_SETS_COMMAND,
      payload: '[{"name":"dev"}]',
    },
    {
      caseName: "a record set missing name",
      command: LIST_RECORD_SETS_COMMAND,
      payload: '[{"NSRecords":["ns1-05.azure-dns.com."]}]',
    },
  ])(
    "fails validation when az returns $caseName",
    async ({ command, payload }) => {
      const client = createAzureDnsClient({
        run: async () => payload,
      });
      const outcome =
        command === LIST_ZONES_COMMAND
          ? client.listZones()
          : client.listNameServerRecordSets(
              "dx.pagopa.it",
              "dx-p-itn-network-rg-01",
            );

      await expect(outcome).rejects.toThrow(
        `Unexpected JSON returned by az ${command}`,
      );
      await expect(outcome).rejects.toMatchObject({
        cause: expect.any(Error),
      });
    },
  );

  it("fails with the original process error as cause when az exits non-zero", async () => {
    const failure = new Error("Please run az login");
    const client = createAzureDnsClient({
      run: async () => {
        throw failure;
      },
    });

    const outcome = client.listZones();

    await expect(outcome).rejects.toThrow(
      `Failed to run az ${LIST_ZONES_COMMAND}`,
    );
    await expect(outcome).rejects.toMatchObject({ cause: failure });
  });

  it("fails with a validation error as cause when az returns an unexpected JSON shape", async () => {
    const client = createAzureDnsClient({
      run: async () => '{"not":"an array"}',
    });

    const outcome = client.listZones();

    await expect(outcome).rejects.toThrow(
      `Unexpected JSON returned by az ${LIST_ZONES_COMMAND}`,
    );
    await expect(outcome).rejects.toMatchObject({
      cause: expect.any(Error),
    });
  });

  it("fails when az does not return valid JSON", async () => {
    const client = createAzureDnsClient({
      run: async () => "not-json",
    });

    const outcome = client.listNameServerRecordSets(
      "dx.pagopa.it",
      "dx-p-itn-network-rg-01",
    );

    await expect(outcome).rejects.toThrow(
      `Invalid JSON returned by az ${LIST_RECORD_SETS_COMMAND}`,
    );
    await expect(outcome).rejects.toMatchObject({
      cause: expect.any(Error),
    });
  });
});
