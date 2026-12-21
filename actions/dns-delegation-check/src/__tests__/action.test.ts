import { describe, expect, it } from "vitest";

import type { AzDnsClient } from "../azure-dns-client.js";

import { type ActionInputs, runAction } from "../action.js";
import { createAzureDnsClient } from "../azure-dns-client.js";

const unusedAzureClient: AzDnsClient = {
  listNameServerRecordSets: async () => {
    throw new Error("az network dns record-set ns list should not be called");
  },
  listZones: async () => {
    throw new Error("az network dns zone list should not be called");
  },
};

const compareInputs = (
  parentData: string,
  childrenData: string,
): ActionInputs => ({
  childrenData,
  labels: "",
  operation: "compare",
  parentData,
  zone: "",
});

describe("dns delegation check action", () => {
  it("succeeds when parent delegation matches child name servers regardless of case, order, and trailing dots", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["NS2-05.AZURE-DNS.NET","ns1-05.azure-dns.com."]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com","ns2-05.azure-dns.net."]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr: "",
      stdout:
        "OK dev.dx.pagopa.it: ns1-05.azure-dns.com, ns2-05.azure-dns.net\nOK: 1 DNS delegation(s) match their child zone name servers\n",
      success: true,
    });
  });

  it("normalizes payload zones, delegation keys, and child labels before comparing", async () => {
    const parentData =
      '{"zone":"DX.PAGOPA.IT.","delegations":{"@":["ns1-99.azure-dns.com"],"DEV.":["NS2-05.AZURE-DNS.NET.","ns1-05.azure-dns.com"]}}';
    const childrenData =
      '[{"zone":"Dx.Pagopa.It.","children":{"Dev.":{"zone":"DEV.DX.PAGOPA.IT.","exists":true,"nameServers":["ns1-05.azure-dns.com.","NS2-05.AZURE-DNS.NET"]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr: "",
      stdout:
        "OK dev.dx.pagopa.it: ns1-05.azure-dns.com, ns2-05.azure-dns.net\nOK: 1 DNS delegation(s) match their child zone name servers\n",
      success: true,
    });
  });

  it("fails with both name server sets when a parent delegation does not match the child zone", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com","ns3-05.azure-dns.net"]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR dev.dx.pagopa.it: parent delegation does not match child zone name servers\n  parent NS: ns1-05.azure-dns.com, ns2-05.azure-dns.net\n  child NS:  ns1-05.azure-dns.com, ns3-05.azure-dns.net\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the child zone does not exist", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":false,"nameServers":[]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR dev.dx.pagopa.it: child DNS zone was not found in its subscription\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a child zone exists but is not delegated by the parent", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"integration":{"zone":"integration.dx.pagopa.it","exists":true,"nameServers":["NS1-05.AZURE-DNS.COM.","ns2-05.azure-dns.net"]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR integration.dx.pagopa.it: child DNS zone exists but is not delegated by dx.pagopa.it\n  child NS:  ns1-05.azure-dns.com, ns2-05.azure-dns.net\nERROR dev.dx.pagopa.it: delegated by dx.pagopa.it but no child zone was checked for this delegation\n  parent NS: ns1-05.azure-dns.com\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the parent delegation has no name servers", async () => {
    const parentData = '{"zone":"dx.pagopa.it","delegations":{"dev":[]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR dev.dx.pagopa.it: parent delegation has no name servers\n  parent NS: []\n  child NS:  ns1-05.azure-dns.com, ns2-05.azure-dns.net\n",
      stdout: "",
      success: false,
    });
  });

  it("reports a child with no name servers and continues checking remaining delegations", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"],"uat":["ns1-01.azure-dns.com"]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":[]},"uat":{"zone":"uat.dx.pagopa.it","exists":false,"nameServers":[]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR dev.dx.pagopa.it: child zone has no name servers\n  parent NS: ns1-05.azure-dns.com\n  child NS:  []\nERROR uat.dx.pagopa.it: child DNS zone was not found in its subscription\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the parent has a delegation without any checked child zone", async () => {
    const parentData =
      '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"],"legacy":["NS2-99.AZURE-DNS.NET.","ns1-99.azure-dns.com"]}}';
    const childrenData =
      '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}]';

    const outcome = await runAction(compareInputs(parentData, childrenData), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR legacy.dx.pagopa.it: delegated by dx.pagopa.it but no child zone was checked for this delegation\n  parent NS: ns1-99.azure-dns.com, ns2-99.azure-dns.net\n",
      stdout: "",
      success: false,
    });
  });
});

describe("input validation", () => {
  it("fails when parent data is not valid JSON", async () => {
    const outcome = await runAction(compareInputs("not json", "[]"), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR: Invalid JSON in parent-data\n  cause: Unexpected token 'o', \"not json\" is not valid JSON\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when children data is not valid JSON", async () => {
    const outcome = await runAction(
      compareInputs('{"zone":"dx.pagopa.it","delegations":{}}', "not json"),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: Invalid JSON in children-data\n  cause: Unexpected token 'o', \"not json\" is not valid JSON\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the parent payload has an invalid structure", async () => {
    const outcome = await runAction(compareInputs("{}", "[]"), {
      az: unusedAzureClient,
    });

    expect(outcome).toEqual({
      stderr:
        "ERROR: invalid parent delegation payload\n  ✖ Invalid input: expected record, received undefined\n    → at delegations\n  ✖ Invalid input: expected string, received undefined\n    → at zone\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a child payload has an invalid structure", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{}}',
        '[{"zone":"dx.pagopa.it"}]',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: invalid child delegation payload\n  ✖ Invalid input: expected record, received undefined\n    → at children\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when children data is not a JSON array", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{}}',
        '{"zone":"dx.pagopa.it","children":{}}',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: children-data must be a JSON array\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a child payload zone differs from the parent zone", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{}}',
        '[{"zone":"uat.dx.pagopa.it","children":{}}]',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: child payload zone uat.dx.pagopa.it does not match parent zone dx.pagopa.it\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the same child label appears in more than one payload", async () => {
    const childPayload =
      '{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}';
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"]}}',
        `[${childPayload},${childPayload}]`,
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: duplicate child data for dev\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a parent delegation value is not an array", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"dev":"ns1-05.azure-dns.com"}}',
        "[]",
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: invalid parent delegation payload\n  ✖ Invalid input: expected array, received string\n    → at delegations.dev\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a parent delegation name server is not a string", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com",42]}}',
        "[]",
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: invalid parent delegation payload\n  ✖ Invalid input: expected string, received number\n    → at delegations.dev[1]\n",
      stdout: "",
      success: false,
    });
  });

  it("rejects parent payloads containing a __proto__ delegation key", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"__proto__":["ns1-05.azure-dns.com"]}}',
        "[]",
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: Unsafe object key '__proto__' in parent-data\n",
      stdout: "",
      success: false,
    });
  });

  it("rejects child payloads containing a __proto__ child key", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{}}',
        '[{"zone":"dx.pagopa.it","children":{"__proto__":{"zone":"__proto__.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}]',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: Unsafe object key '__proto__' in children-data\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when a child entry has an invalid structure", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{}}',
        '[{"zone":"dx.pagopa.it","children":{"dev":{"exists":"yes"}}}]',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: invalid child delegation payload\n  ✖ Invalid input: expected boolean, received string\n    → at children.dev.exists\n",
      stdout: "",
      success: false,
    });
  });
});

describe("comparison input validation", () => {
  it("fails with an explicit error when no delegations were checked", async () => {
    const outcome = await runAction(
      compareInputs('{"zone":"dx.pagopa.it","delegations":{}}', "[]"),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: no DNS delegations were checked\n",
      stdout: "",
      success: false,
    });
  });
});

describe("collection", () => {
  it("collects normalized parent delegations while skipping apex records", async () => {
    const recordSetCalls: { resourceGroup: string; zone: string }[] = [];
    const az: AzDnsClient = {
      listNameServerRecordSets: async (zone, resourceGroup) => {
        recordSetCalls.push({ resourceGroup, zone });
        return [
          { name: "uat", nameServers: ["ns1-01.azure-dns.com."] },
          { name: "@", nameServers: ["ns1-99.azure-dns.com."] },
          {
            name: "DEV",
            nameServers: ["NS1-05.AZURE-DNS.COM.", "ns2-05.azure-dns.net."],
          },
        ];
      },
      listZones: async () => [
        {
          name: "other.example",
          nameServers: [],
          resourceGroup: "other-rg",
        },
        {
          name: "DX.PAGOPA.IT",
          nameServers: [],
          resourceGroup: "dx-p-itn-network-rg-01",
        },
      ],
    };

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "",
        operation: "collect-parent",
        parentData: "",
        zone: "DX.PAGOPA.IT.",
      },
      { az },
    );

    const data =
      '{"delegations":{"dev":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"],"uat":["ns1-01.azure-dns.com"]},"zone":"dx.pagopa.it"}';
    expect(outcome).toEqual({
      data,
      stderr: "",
      stdout: `${data}\n`,
      success: true,
    });
    expect(recordSetCalls).toEqual([
      { resourceGroup: "dx-p-itn-network-rg-01", zone: "dx.pagopa.it" },
    ]);
  });

  it("fails when a parent NS record set name is not a valid delegation label", async () => {
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => [
        { name: "__proto__", nameServers: ["ns1-05.azure-dns.com."] },
      ],
      listZones: async () => [
        {
          name: "dx.pagopa.it",
          nameServers: [],
          resourceGroup: "dx-p-itn-network-rg-01",
        },
      ],
    };

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "",
        operation: "collect-parent",
        parentData: "",
        zone: "dx.pagopa.it",
      },
      { az },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: Invalid parent delegation label: __proto__\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when the parent zone is not found", async () => {
    let recordSetCalls = 0;
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => {
        recordSetCalls += 1;
        return [];
      },
      listZones: async () => [
        {
          name: "other.example",
          nameServers: [],
          resourceGroup: "other-rg",
        },
      ],
    };

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "",
        operation: "collect-parent",
        parentData: "",
        zone: "missing.pagopa.it",
      },
      { az },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: DNS zone 'missing.pagopa.it' was not found in the current subscription\n",
      stdout: "",
      success: false,
    });
    expect(recordSetCalls).toBe(0);
  });

  it("collects child zone existence and normalized name servers for each label", async () => {
    let listZonesCalls = 0;
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => {
        throw new Error("NS record sets must not be listed for children");
      },
      listZones: async () => {
        listZonesCalls += 1;
        return [
          {
            name: "dx.pagopa.it",
            nameServers: [],
            resourceGroup: "dx-p-itn-network-rg-01",
          },
          {
            name: "DEV.dx.pagopa.it",
            nameServers: ["NS1-05.AZURE-DNS.COM.", "ns2-05.azure-dns.net."],
            resourceGroup: "dx-d-itn-network-rg-01",
          },
          {
            name: "uat.dx.pagopa.it",
            nameServers: ["ns1-01.azure-dns.com.", "ns2-01.azure-dns.net"],
            resourceGroup: "dx-u-itn-network-rg-01",
          },
        ];
      },
    };

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "DEV.,uat.,missing",
        operation: "collect-children",
        parentData: "",
        zone: "DX.PAGOPA.IT.",
      },
      { az },
    );

    const data =
      '{"children":{"dev":{"exists":true,"nameServers":["ns1-05.azure-dns.com","ns2-05.azure-dns.net"],"zone":"dev.dx.pagopa.it"},"missing":{"exists":false,"nameServers":[],"zone":"missing.dx.pagopa.it"},"uat":{"exists":true,"nameServers":["ns1-01.azure-dns.com","ns2-01.azure-dns.net"],"zone":"uat.dx.pagopa.it"}},"zone":"dx.pagopa.it"}';
    expect(outcome).toEqual({
      data,
      stderr: "",
      stdout: `${data}\n`,
      success: true,
    });
    expect(listZonesCalls).toBe(1);
  });
});

describe("required inputs", () => {
  it("fails before running Azure commands when required inputs are missing", async () => {
    const cases: [ActionInputs, string][] = [
      [
        {
          childrenData: "[]",
          labels: "",
          operation: "collect-parent",
          parentData: "",
          zone: "",
        },
        "ERROR: zone must be set for collect-parent\n",
      ],
      [
        {
          childrenData: "[]",
          labels: "",
          operation: "collect-children",
          parentData: "",
          zone: "dx.pagopa.it",
        },
        "ERROR: labels must be set for collect-children\n",
      ],
      [compareInputs("", "[]"), "ERROR: parent-data must be set for compare\n"],
      [
        compareInputs('{"zone":"dx.pagopa.it","delegations":{}}', ""),
        "ERROR: children-data must be set for compare\n",
      ],
    ];

    for (const [inputs, stderr] of cases) {
      const outcome = await runAction(inputs, { az: unusedAzureClient });
      expect(outcome).toEqual({ stderr, stdout: "", success: false });
    }
  });
});

describe("normalized label validation", () => {
  it("fails when child labels collide after normalization", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"]}}',
        '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]},"DEV.":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-05.azure-dns.com"]}}}]',
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: duplicate child data for dev\n",
      stdout: "",
      success: false,
    });
  });

  it("fails when parent delegation labels collide after normalization", async () => {
    const outcome = await runAction(
      compareInputs(
        '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"],"DEV.":["ns1-05.azure-dns.com"]}}',
        "[]",
      ),
      { az: unusedAzureClient },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: duplicate parent delegation data for dev\n",
      stdout: "",
      success: false,
    });
  });

  it("rejects duplicate child labels after normalization", async () => {
    let listZonesCalls = 0;
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => [],
      listZones: async () => {
        listZonesCalls += 1;
        return [];
      },
    };

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "dev,DEV.",
        operation: "collect-children",
        parentData: "",
        zone: "dx.pagopa.it",
      },
      { az },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: Duplicate child DNS label: dev\n",
      stdout: "",
      success: false,
    });
    expect(listZonesCalls).toBe(0);
  });
});

describe("failure reporting", () => {
  it("surfaces the underlying Azure CLI error and stderr when collection fails", async () => {
    const cliError = Object.assign(
      new Error("Command failed: az network dns zone list -o json"),
      {
        stderr:
          "ERROR: Please run 'az login' to setup account.\nHint: use --help\n",
      },
    );
    const az = createAzureDnsClient({
      run: async () => {
        throw cliError;
      },
    });

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "",
        operation: "collect-parent",
        parentData: "",
        zone: "dx.pagopa.it",
      },
      { az },
    );

    expect(outcome).toEqual({
      stderr:
        "ERROR: Failed to run az network dns zone list -o json\n  cause: Command failed: az network dns zone list -o json\n  stderr: ERROR: Please run 'az login' to setup account.\n    Hint: use --help\n",
      stdout: "",
      success: false,
    });
  });

  it("includes nested causes once and stops when a cause cycle is present", async () => {
    const rootCause = new Error("root cause");
    const wrapper = new Error("wrapper message", { cause: rootCause });
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => [],
      listZones: async () => {
        throw wrapper;
      },
    };
    rootCause.cause = wrapper;

    const outcome = await runAction(
      {
        childrenData: "[]",
        labels: "",
        operation: "collect-parent",
        parentData: "",
        zone: "dx.pagopa.it",
      },
      { az },
    );

    expect(outcome).toEqual({
      stderr: "ERROR: wrapper message\n  cause: root cause\n",
      stdout: "",
      success: false,
    });
  });
});
