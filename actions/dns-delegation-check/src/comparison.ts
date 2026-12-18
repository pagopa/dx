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
    throw new Error(`child zone ${childZone} returned no name servers`);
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
  const parentDelegations = new Map<string, string[]>();
  for (const [label, nameServers] of Object.entries(parent.delegations)) {
    if (label === "" || label === "@") {
      continue;
    }
    parentDelegations.set(label, normalizeNameServers(nameServers));
  }
  const children = new Map<string, ChildEntry>();
  for (const childPayload of childPayloads) {
    if (childPayload.zone !== parent.zone) {
      throw new Error(
        `child payload zone ${childPayload.zone} does not match parent zone ${parent.zone}`,
      );
    }
    for (const [label, child] of Object.entries(childPayload.children)) {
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
      parent.zone,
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
        `ERROR ${label}.${parent.zone}: delegated by ${parent.zone} but no child zone was checked for this delegation\n  parent NS: ${parentNs.join(", ")}`,
      );
    }
  }

  if (errorLines.length === 0 && okLines.length > 0) {
    okLines.push(
      `OK: ${okLines.length} DNS delegation(s) match their child zone name servers`,
    );
    return {
      stderr: "",
      stdout: `${okLines.join("\n")}\n`,
      success: true,
    };
  }

  return {
    stderr: errorLines.length > 0 ? `${errorLines.join("\n")}\n` : "",
    stdout: "",
    success: false,
  };
};
