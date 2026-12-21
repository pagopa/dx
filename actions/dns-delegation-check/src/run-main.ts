/**
 * @fileoverview Adapts the DNS delegation action logic to the GitHub Actions
 * runtime. Input reading, logging, outputs, and failure reporting are injected
 * so the wiring can be tested without the Actions environment.
 */

import type { ActionDependencies, ActionInputs } from "./action.js";

import { runAction } from "./action.js";

export interface ActionRuntime {
  getInput: (name: string) => string;
  info: (message: string) => void;
  setFailed: (message: string) => void;
  setOutput: (name: string, value: string) => void;
}

const readInputs = (runtime: ActionRuntime): ActionInputs => ({
  childrenData: runtime.getInput("children-data"),
  labels: runtime.getInput("labels"),
  operation: runtime.getInput("operation"),
  parentData: runtime.getInput("parent-data"),
  zone: runtime.getInput("zone"),
});

export const runMain = async (
  runtime: ActionRuntime,
  dependencies: ActionDependencies,
): Promise<void> => {
  const outcome = await runAction(readInputs(runtime), dependencies);
  if (outcome.stdout.length > 0) {
    runtime.info(outcome.stdout.trimEnd());
  }
  if (outcome.data !== undefined) {
    runtime.setOutput("data", outcome.data);
  }
  if (!outcome.success) {
    runtime.setFailed(
      outcome.stderr.trimEnd() || "DNS delegation check failed",
    );
  }
};
