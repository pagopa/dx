/**
 * @fileoverview Tests for the GitHub Actions runtime wiring of the DNS
 * delegation check action.
 */

import { describe, expect, it } from "vitest";

import type { AzDnsClient } from "../azure-dns-client.js";

import { runMain } from "../run-main.js";

describe("dns delegation check action runtime", () => {
  it("reads action inputs, logs collected data, and writes the data output", async () => {
    const inputs: Record<string, string> = {
      "children-data": "[]",
      labels: "",
      operation: "collect-parent",
      "parent-data": "",
      zone: "dx.pagopa.it",
    };
    const logs: string[] = [];
    const outputs: [string, string][] = [];
    const failures: string[] = [];
    const runtime = {
      getInput: (name: string): string => inputs[name] ?? "",
      info: (message: string): void => {
        logs.push(message);
      },
      setFailed: (message: string): void => {
        failures.push(message);
      },
      setOutput: (name: string, value: string): void => {
        outputs.push([name, value]);
      },
    };
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => [
        {
          name: "dev",
          nameServers: ["NS1-05.AZURE-DNS.COM."],
        },
      ],
      listZones: async () => [
        {
          name: "dx.pagopa.it",
          nameServers: [],
          resourceGroup: "dx-p-itn-network-rg-01",
        },
      ],
    };

    await runMain(runtime, { az });

    const data =
      '{"delegations":{"dev":["ns1-05.azure-dns.com"]},"zone":"dx.pagopa.it"}';
    expect(logs).toEqual([data]);
    expect(outputs).toEqual([["data", data]]);
    expect(failures).toEqual([]);
  });

  it("marks the action as failed without setting data when comparison fails", async () => {
    const inputs: Record<string, string> = {
      "children-data":
        '[{"zone":"dx.pagopa.it","children":{"dev":{"zone":"dev.dx.pagopa.it","exists":true,"nameServers":["ns1-99.azure-dns.com"]}}}]',
      labels: "",
      operation: "compare",
      "parent-data":
        '{"zone":"dx.pagopa.it","delegations":{"dev":["ns1-05.azure-dns.com"]}}',
      zone: "",
    };
    const logs: string[] = [];
    const outputs: [string, string][] = [];
    const failures: string[] = [];
    const runtime = {
      getInput: (name: string): string => inputs[name] ?? "",
      info: (message: string): void => {
        logs.push(message);
      },
      setFailed: (message: string): void => {
        failures.push(message);
      },
      setOutput: (name: string, value: string): void => {
        outputs.push([name, value]);
      },
    };
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => {
        throw new Error("az must not be called for compare");
      },
      listZones: async () => {
        throw new Error("az must not be called for compare");
      },
    };

    await runMain(runtime, { az });

    expect(logs).toEqual([]);
    expect(outputs).toEqual([]);
    expect(failures).toEqual([
      "ERROR dev.dx.pagopa.it: parent delegation does not match child zone name servers\n  parent NS: ns1-05.azure-dns.com\n  child NS:  ns1-99.azure-dns.com",
    ]);
  });

  it("marks the action as failed for an unsupported operation", async () => {
    const inputs: Record<string, string> = {
      "children-data": "[]",
      labels: "",
      operation: "",
      "parent-data": "",
      zone: "",
    };
    const failures: string[] = [];
    const runtime = {
      getInput: (name: string): string => inputs[name] ?? "",
      info: (): void => {},
      setFailed: (message: string): void => {
        failures.push(message);
      },
      setOutput: (): void => {},
    };
    const az: AzDnsClient = {
      listNameServerRecordSets: async () => [],
      listZones: async () => [],
    };

    await runMain(runtime, { az });

    expect(failures).toEqual([
      "ERROR: Unsupported DNS delegation operation: <empty>",
    ]);
  });
});
