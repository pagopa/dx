/**
 * @fileoverview Azure DNS client port and Azure CLI adapter.
 *
 * Defines the boundary the DNS delegation check uses to read Azure DNS zones
 * and NS record sets, and adapts it to the `az` CLI JSON output.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

/** Port used by the domain logic to read Azure DNS data. */
export interface AzDnsClient {
  listNameServerRecordSets: (
    zone: string,
    resourceGroup: string,
  ) => Promise<AzureDnsRecordSet[]>;
  listZones: () => Promise<AzureDnsZone[]>;
}

export interface AzureDnsClientOptions {
  executable?: string;
}

export interface AzureDnsRecordSet {
  name: string;
  nameServers: string[];
}

export interface AzureDnsZone {
  name: string;
  nameServers: string[];
  resourceGroup: string;
}

const NameServerRecordSchema = z.union([
  z.string(),
  z.object({ NSRecord: z.string() }).transform(({ NSRecord }) => NSRecord),
  z.object({ nsdname: z.string() }).transform(({ nsdname }) => nsdname),
]);

const NameServerRecordListSchema = z.array(NameServerRecordSchema);

const RawZoneSchema = z
  .object({
    name: z.string(),
    NameServers: NameServerRecordListSchema.optional(),
    nameServers: NameServerRecordListSchema.optional(),
    resourceGroup: z.string().optional().default(""),
  })
  .transform(({ name, nameServers, NameServers, resourceGroup }) => ({
    name,
    nameServers: nameServers ?? NameServers ?? [],
    resourceGroup,
  }));

const RawRecordSetSchema = z
  .object({
    name: z.string().optional().default(""),
    NSRecords: NameServerRecordListSchema.optional(),
    nsRecords: NameServerRecordListSchema.optional(),
  })
  .transform(({ name, NSRecords, nsRecords }) => ({
    name,
    nameServers: NSRecords ?? nsRecords ?? [],
  }));

const runJsonCommand = async <T>(
  executable: string,
  args: readonly string[],
  schema: z.ZodType<T>,
): Promise<T> => {
  const commandLine = `${executable} ${args.join(" ")}`;
  let stdout: string;
  try {
    ({ stdout } = await execFileAsync(executable, args, {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    }));
  } catch (error) {
    throw new Error(`Failed to run ${commandLine}`, { cause: error });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch (error) {
    throw new Error(`Invalid JSON returned by ${commandLine}`, {
      cause: error,
    });
  }
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    throw new Error(`Unexpected JSON returned by ${commandLine}`, {
      cause: validated.error,
    });
  }
  return validated.data;
};

export const createAzureDnsClient = ({
  executable = "az",
}: AzureDnsClientOptions = {}): AzDnsClient => ({
  listNameServerRecordSets: async (zone, resourceGroup) =>
    runJsonCommand(
      executable,
      [
        "network",
        "dns",
        "record-set",
        "ns",
        "list",
        "--zone-name",
        zone,
        "--resource-group",
        resourceGroup,
        "-o",
        "json",
      ],
      z.array(RawRecordSetSchema),
    ),
  listZones: async () =>
    runJsonCommand(
      executable,
      ["network", "dns", "zone", "list", "-o", "json"],
      z.array(RawZoneSchema),
    ),
});
