/**
 * @fileoverview Compares parent DNS delegations with collected child zone
 * name servers and builds the check report.
 */

import type { ChildEntry, ChildPayload, ParentPayload } from "./schema.js";

import { normalizeDnsName, normalizeNameServers } from "./dns-names.js";

export interface ComparisonOutcome {
  stderr: string;
  stdout: string;
  success: boolean;
}

interface ComparisonLine {
  line: string;
  ok: boolean;
}

const isApexLabel = (label: string): boolean =>
  label.length === 0 || label === "@";

const compareChild = (
  label: string,
  child: ChildEntry,
  parentZone: string,
  parentDelegations: ReadonlyMap<string, string[]>,
): ComparisonLine => {
  const childZone = normalizeDnsName(child.zone ?? `${label}.${parentZone}`);
  if (!child.exists) {
    return {
      line: `ERROR ${childZone}: child DNS zone was not found in its subscription`,
      ok: false,
    };
  }
  const parentNs = parentDelegations.get(label);
  const childNs = normalizeNameServers(child.nameServers ?? []);
  if (parentNs === undefined) {
    return {
      line: `ERROR ${childZone}: child DNS zone exists but is not delegated by ${parentZone}\n  child NS:  ${childNs.join(", ")}`,
      ok: false,
    };
  }
  if (childNs.length === 0) {
    return {
      line: `ERROR ${childZone}: child zone has no name servers\n  parent NS: ${parentNs.join(", ")}\n  child NS:  []`,
      ok: false,
    };
  }
  if (parentNs.length === 0) {
    return {
      line: `ERROR ${childZone}: parent delegation has no name servers\n  parent NS: []\n  child NS:  ${childNs.join(", ")}`,
      ok: false,
    };
  }
  if (
    parentNs.length !== childNs.length ||
    parentNs.some((value, index) => value !== childNs[index])
  ) {
    return {
      line: `ERROR ${childZone}: parent delegation does not match child zone name servers\n  parent NS: ${parentNs.join(", ")}\n  child NS:  ${childNs.join(", ")}`,
      ok: false,
    };
  }
  return { line: `OK ${childZone}: ${childNs.join(", ")}`, ok: true };
};

export const compareDelegations = (
  parent: ParentPayload,
  childPayloads: ChildPayload[],
): ComparisonOutcome => {
  const parentZone = normalizeDnsName(parent.zone);
  const parentDelegations = new Map<string, string[]>();
  for (const [rawLabel, nameServers] of Object.entries(parent.delegations)) {
    const label = normalizeDnsName(rawLabel);
    if (isApexLabel(label)) {
      continue;
    }
    if (parentDelegations.has(label)) {
      throw new Error(`duplicate parent delegation data for ${label}`);
    }
    parentDelegations.set(label, normalizeNameServers(nameServers));
  }
  const children = new Map<string, ChildEntry>();
  for (const childPayload of childPayloads) {
    const childPayloadZone = normalizeDnsName(childPayload.zone);
    if (childPayloadZone !== parentZone) {
      throw new Error(
        `child payload zone ${childPayloadZone} does not match parent zone ${parentZone}`,
      );
    }
    for (const [rawLabel, child] of Object.entries(childPayload.children)) {
      const label = normalizeDnsName(rawLabel);
      if (isApexLabel(label)) {
        continue;
      }
      if (children.has(label)) {
        throw new Error(`duplicate child data for ${label}`);
      }
      children.set(label, child);
    }
  }

  const okLines: string[] = [];
  const errorLines: string[] = [];
  for (const [label, child] of children) {
    const comparison = compareChild(
      label,
      child,
      parentZone,
      parentDelegations,
    );
    if (comparison.ok) {
      okLines.push(comparison.line);
    } else {
      errorLines.push(comparison.line);
    }
  }

  for (const [label, parentNs] of parentDelegations) {
    if (!children.has(label)) {
      errorLines.push(
        `ERROR ${label}.${parentZone}: delegated by ${parentZone} but no child zone was checked for this delegation\n  parent NS: ${parentNs.join(", ")}`,
      );
    }
  }

  if (errorLines.length > 0) {
    return {
      stderr: `${errorLines.join("\n")}\n`,
      stdout: "",
      success: false,
    };
  }
  if (okLines.length === 0) {
    return {
      stderr: "ERROR: no DNS delegations were checked\n",
      stdout: "",
      success: false,
    };
  }
  okLines.push(
    `OK: ${okLines.length} DNS delegation(s) match their child zone name servers`,
  );
  return {
    stderr: "",
    stdout: `${okLines.join("\n")}\n`,
    success: true,
  };
};
