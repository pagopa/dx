/**
 * @fileoverview DNS name normalization and validation shared by collection
 * and comparison.
 */

const ZONE_PATTERN =
  /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const LABEL_PATTERN =
  /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

export const normalizeDnsName = (value: string): string =>
  value.toLowerCase().replace(/\.+$/, "");

export const normalizeNameServers = (
  nameServers: readonly string[],
): string[] =>
  [
    ...new Set(
      nameServers
        .map(normalizeDnsName)
        .filter((nameServer) => nameServer.length > 0),
    ),
  ].sort();

export const normalizeZone = (rawZone: string): string => {
  const zone = normalizeDnsName(rawZone);
  if (zone.length === 0) {
    throw new Error("zone must not be empty");
  }
  if (!ZONE_PATTERN.test(zone)) {
    throw new Error(`Invalid DNS zone name: ${rawZone}`);
  }
  return zone;
};

export const parseDelegationLabel = (rawLabel: string): string => {
  const label = normalizeDnsName(rawLabel);
  if (label.length === 0) {
    throw new Error("Empty parent delegation label");
  }
  if (!LABEL_PATTERN.test(label)) {
    throw new Error(`Invalid parent delegation label: ${rawLabel}`);
  }
  return label;
};

export const parseLabels = (rawLabels: string): string[] => {
  if (rawLabels.length === 0) {
    throw new Error("labels must not be empty");
  }
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const rawLabel of rawLabels.split(",")) {
    const label = normalizeDnsName(rawLabel);
    if (label.length === 0) {
      throw new Error("Empty child DNS label in labels");
    }
    if (!LABEL_PATTERN.test(label)) {
      throw new Error(`Invalid child DNS label: ${rawLabel}`);
    }
    if (seen.has(label)) {
      throw new Error(`Duplicate child DNS label: ${label}`);
    }
    seen.add(label);
    labels.push(label);
  }
  return labels;
};
