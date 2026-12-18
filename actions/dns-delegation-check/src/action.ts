/**
 * @fileoverview Action entry logic for the DNS delegation check.
 *
 * Owns the public action contract: maps inputs to the requested operation and
 * returns the collected JSON output plus human-readable check results.
 */

import type { AzDnsClient } from "./azure-dns-client.js";

import { collectChildren, collectParent } from "./collection.js";
import { compareDelegations } from "./comparison.js";
import { parseChildPayloads, parseParentPayload } from "./payload.js";

export interface ActionDependencies {
  az: AzDnsClient;
}

export interface ActionInputs {
  childrenData: string;
  labels: string;
  operation: string;
  parentData: string;
  zone: string;
}

export interface ActionOutcome {
  data?: string;
  stderr: string;
  stdout: string;
  success: boolean;
}

const collectionOutcome = (data: string): ActionOutcome => ({
  data,
  stderr: "",
  stdout: `${data}\n`,
  success: true,
});

const requireInput = (
  value: string,
  inputName: string,
  operation: string,
): void => {
  if (value.length === 0) {
    throw new Error(`${inputName} must be set for ${operation}`);
  }
};

const runOperation = async (
  inputs: ActionInputs,
  dependencies: ActionDependencies,
): Promise<ActionOutcome> => {
  if (inputs.operation === "compare") {
    requireInput(inputs.parentData, "parent-data", "compare");
    requireInput(inputs.childrenData, "children-data", "compare");
    const parent = parseParentPayload(inputs.parentData);
    const children = parseChildPayloads(inputs.childrenData);
    return compareDelegations(parent, children);
  }
  if (inputs.operation === "collect-parent") {
    requireInput(inputs.zone, "zone", "collect-parent");
    return collectionOutcome(await collectParent(inputs.zone, dependencies.az));
  }
  if (inputs.operation === "collect-children") {
    requireInput(inputs.zone, "zone", "collect-children");
    requireInput(inputs.labels, "labels", "collect-children");
    return collectionOutcome(
      await collectChildren(inputs.zone, inputs.labels, dependencies.az),
    );
  }
  throw new Error(
    `Unsupported DNS delegation operation: ${inputs.operation || "<empty>"}`,
  );
};

export const runAction = async (
  inputs: ActionInputs,
  dependencies: ActionDependencies,
): Promise<ActionOutcome> => {
  try {
    return await runOperation(inputs, dependencies);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      stderr: `ERROR: ${message}\n`,
      stdout: "",
      success: false,
    };
  }
};
