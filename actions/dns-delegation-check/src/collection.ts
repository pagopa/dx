/**
 * @fileoverview Collects parent delegations and child zone data through the
 * Azure DNS port.
 */

import type { AzDnsClient, AzureDnsZone } from "./azure-dns-client.js";

import {
  normalizeDnsName,
  normalizeNameServers,
  normalizeZone,
  parseDelegationLabel,
  parseLabels,
} from "./dns-names.js";
import { toCompactJson } from "./json.js";

const selectUniqueZone = (
  zones: readonly AzureDnsZone[],
  zone: string,
): AzureDnsZone | undefined => {
  const matches = zones.filter(
    (candidate) => normalizeDnsName(candidate.name) === zone,
  );
  if (matches.length > 1) {
    throw new Error(
      `More than one DNS zone named '${zone}' was found in the current subscription`,
    );
  }
  return matches[0];
};

export const collectParent = async (
  rawZone: string,
  az: AzDnsClient,
): Promise<string> => {
  const zone = normalizeZone(rawZone);
  const zones = await az.listZones();
  const matchedZone = selectUniqueZone(zones, zone);
  if (matchedZone === undefined) {
    throw new Error(
      `DNS zone '${zone}' was not found in the current subscription`,
    );
  }
  if (matchedZone.resourceGroup.length === 0) {
    throw new Error(`DNS zone '${zone}' has no resource group in az output`);
  }

  const records = await az.listNameServerRecordSets(
    zone,
    matchedZone.resourceGroup,
  );
  const delegations = new Map<string, string[]>();
  for (const record of records) {
    const rawName = normalizeDnsName(record.name);
    if (rawName === "" || rawName === "@") {
      continue;
    }
    const label = parseDelegationLabel(record.name);
    delegations.set(label, normalizeNameServers(record.nameServers));
  }
  return toCompactJson({ delegations: Object.fromEntries(delegations), zone });
};

export const collectChildren = async (
  rawZone: string,
  rawLabels: string,
  az: AzDnsClient,
): Promise<string> => {
  const zone = normalizeZone(rawZone);
  const labels = parseLabels(rawLabels);
  const zones = await az.listZones();

  const children: Record<
    string,
    { exists: boolean; nameServers: string[]; zone: string }
  > = {};
  for (const label of labels) {
    const childZone = `${label}.${zone}`;
    const matchedZone = selectUniqueZone(zones, childZone);
    if (matchedZone === undefined) {
      children[label] = { exists: false, nameServers: [], zone: childZone };
      continue;
    }
    children[label] = {
      exists: true,
      nameServers: normalizeNameServers(matchedZone.nameServers),
      zone: childZone,
    };
  }
  return toCompactJson({ children, zone });
};
