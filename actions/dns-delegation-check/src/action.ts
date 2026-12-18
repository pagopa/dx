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

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const extractStderr = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null || !("stderr" in error)) {
    return undefined;
  }
  const { stderr } = error;
  if (typeof stderr !== "string") {
    return undefined;
  }
  const trimmed = stderr.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const isSchemaValidationError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "issues" in error &&
  Array.isArray(error.issues);

const formatFailure = (error: unknown): string => {
  const lines = [`ERROR: ${errorMessage(error)}`];
  const seen = new Set<unknown>([error]);
  let current: unknown = error instanceof Error ? error.cause : undefined;
  while (current !== undefined && current !== null && !seen.has(current)) {
    seen.add(current);
    const message = errorMessage(current);
    const stderr = extractStderr(current);
    // Schema validation causes duplicate the wrapper message with verbose issues.
    if (!isSchemaValidationError(current) && message.length > 0) {
      lines.push(`  cause: ${message}`);
    }
    if (stderr !== undefined && !message.includes(stderr)) {
      lines.push(
        ...stderr
          .split("\n")
          .map((line, index) =>
            index === 0 ? `  stderr: ${line}` : `    ${line}`,
          ),
      );
    }
    current = current instanceof Error ? current.cause : undefined;
  }
  return `${lines.join("\n")}\n`;
};

export const runAction = async (
  inputs: ActionInputs,
  dependencies: ActionDependencies,
): Promise<ActionOutcome> => {
  try {
    return await runOperation(inputs, dependencies);
  } catch (error) {
    return {
      stderr: formatFailure(error),
      stdout: "",
      success: false,
    };
  }
};
