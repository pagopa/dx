/**
 * @fileoverview End-to-end tests for collection through the Azure CLI adapter
 * and comparison through the action.
 */

import { describe, expect, it } from "vitest";

import { runAction } from "../action.js";
import { type AzDnsClient, createAzureDnsClient } from "../azure-dns-client.js";
import { ChildPayloadSchema, ParentPayloadSchema } from "../schema.js";

const ZONES_FIXTURE = [
  {
    name: "dx.pagopa.it",
    nameServers: ["ns1-01.azure-dns.com.", "ns2-01.azure-dns.net."],
    resourceGroup: "dx-p-itn-network-rg-01",
  },
  {
    name: "DEV.dx.pagopa.it",
    nameServers: ["NS1-05.AZURE-DNS.COM.", "ns2-05.azure-dns.net."],
    resourceGroup: "dx-d-itn-network-rg-01",
  },
  {
    name: "uat.dx.pagopa.it",
    nameServers: ["ns1-01.azure-dns.com.", "ns2-01.azure-dns.net."],
    resourceGroup: "dx-u-itn-network-rg-01",
  },
];

const RECORD_SETS_FIXTURE = [
  { name: "@", NSRecords: [{ nsdname: "ns1-07.azure-dns.com." }] },
  {
    name: "DEV",
    NSRecords: [
      { nsdname: "NS1-05.AZURE-DNS.COM." },
      { nsdname: "ns2-05.azure-dns.net." },
    ],
  },
  {
    name: "uat",
    NSRecords: [
      { nsdname: "ns1-01.azure-dns.com." },
      { nsdname: "ns2-01.azure-dns.net." },
    ],
  },
  { name: "legacy", NSRecords: [{ nsdname: "ns1-99.azure-dns.com." }] },
];

interface FakeAzFixture {
  az: AzDnsClient;
  calls: string[];
}

const createFakeAz = (): FakeAzFixture => {
  const calls: string[] = [];
  const az = createAzureDnsClient({
    run: async (args) => {
      const command = args.join(" ");
      calls.push(command);
      if (args[2] === "zone" && args[3] === "list") {
        return JSON.stringify(ZONES_FIXTURE);
      }
      if (args[2] === "record-set" && args[3] === "ns") {
        return JSON.stringify(RECORD_SETS_FIXTURE);
      }
      throw new Error(`unexpected az invocation: ${command}`);
    },
  });
  return { az, calls };
};

const collectParentOutcome = (az: AzDnsClient) =>
  runAction(
    {
      childrenData: "[]",
      labels: "",
      operation: "collect-parent",
      parentData: "",
      zone: "DX.PAGOPA.IT.",
    },
    { az },
  );

const collectChildrenOutcome = (az: AzDnsClient, labels: string) =>
  runAction(
    {
      childrenData: "[]",
      labels,
      operation: "collect-children",
      parentData: "",
      zone: "dx.pagopa.it",
    },
    { az },
  );

const parseParentFixture = (data: string | undefined) => {
  const parsed = ParentPayloadSchema.safeParse(JSON.parse(data ?? ""));
  if (!parsed.success) {
    throw new Error("Invalid parent payload fixture", { cause: parsed.error });
  }
  return parsed.data;
};

const parseChildrenFixture = (data: string | undefined) => {
  const parsed = ChildPayloadSchema.safeParse(JSON.parse(data ?? ""));
  if (!parsed.success) {
    throw new Error("Invalid children payload fixture", {
      cause: parsed.error,
    });
  }
  return parsed.data;
};

describe("DNS delegation check with fake az CLI", () => {
  it("collects parent delegations and child zones through the az CLI", async () => {
    const { az, calls } = createFakeAz();
    const parentOutcome = await collectParentOutcome(az);
    const childrenOutcome = await collectChildrenOutcome(az, "dev,uat,missing");

    const parentData =
      '{"delegations":{"dev":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"],"legacy":["ns1-99.azure-dns.com"],"uat":["ns1-01.azure-dns.com","ns2-01.azure-dns.net"]},"zone":"dx.pagopa.it"}';
    const childrenData =
      '{"children":{"dev":{"exists":true,"nameServers":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"],"zone":"dev.dx.pagopa.it"},"missing":{"exists":false,"nameServers":[],"zone":"missing.dx.pagopa.it"},"uat":{"exists":true,"nameServers":["ns1-01.azure-dns.com","ns2-01.azure-dns.net"],"zone":"uat.dx.pagopa.it"}},"zone":"dx.pagopa.it"}';
    expect(parentOutcome).toEqual({
      data: parentData,
      stderr: "",
      stdout: `${parentData}\n`,
      success: true,
    });
    expect(childrenOutcome).toEqual({
      data: childrenData,
      stderr: "",
      stdout: `${childrenData}\n`,
      success: true,
    });
    expect(calls).toEqual([
      "network dns zone list -o json",
      "network dns record-set ns list --zone-name dx.pagopa.it --resource-group dx-p-itn-network-rg-01 -o json",
      "network dns zone list -o json",
    ]);
  });

  it("compares collected payloads successfully when every checked delegation matches", async () => {
    const { az } = createFakeAz();
    const parentOutcome = await collectParentOutcome(az);
    const childrenOutcome = await collectChildrenOutcome(az, "dev,uat");

    const parent = parseParentFixture(parentOutcome.data);
    const children = parseChildrenFixture(childrenOutcome.data);
    const parentWithoutLegacy = {
      ...parent,
      delegations: Object.fromEntries(
        Object.entries(parent.delegations).filter(
          ([label]) => label !== "legacy",
        ),
      ),
    };

    const compareOutcome = await runAction(
      {
        childrenData: JSON.stringify([children]),
        labels: "",
        operation: "compare",
        parentData: JSON.stringify(parentWithoutLegacy),
        zone: "",
      },
      { az },
    );

    expect(compareOutcome).toEqual({
      stderr: "",
      stdout:
        "OK dev.dx.pagopa.it: ns1-05.azure-dns.com, ns2-05.azure-dns.net\nOK uat.dx.pagopa.it: ns1-01.azure-dns.com, ns2-01.azure-dns.net\nOK: 2 DNS delegation(s) match their child zone name servers\n",
      success: true,
    });
  });

  it("fails comparison when a parent delegation was not checked", async () => {
    const { az } = createFakeAz();
    const parentOutcome = await collectParentOutcome(az);
    const childrenOutcome = await collectChildrenOutcome(az, "dev,uat");
    const children = parseChildrenFixture(childrenOutcome.data);

    const compareOutcome = await runAction(
      {
        childrenData: JSON.stringify([children]),
        labels: "",
        operation: "compare",
        parentData: parentOutcome.data ?? "",
        zone: "",
      },
      { az },
    );

    expect(compareOutcome).toEqual({
      stderr:
        "ERROR legacy.dx.pagopa.it: delegated by dx.pagopa.it but no child zone was checked for this delegation\n  parent NS: ns1-99.azure-dns.com\n",
      stdout: "",
      success: false,
    });
  });
});
