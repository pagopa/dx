/**
 * @fileoverview Entrypoint for the DNS delegation check GitHub Action.
 *
 * Wires the GitHub Actions runtime and Azure CLI adapter into `runMain`.
 */

import * as core from "@actions/core";

import { createAzureDnsClient } from "./azure-dns-client.js";
import { runMain } from "./run-main.js";

void runMain(
  {
    getInput: (name) => core.getInput(name),
    info: (message) => core.info(message),
    setFailed: (message) => core.setFailed(message),
    setOutput: (name, value) => core.setOutput(name, value),
  },
  { az: createAzureDnsClient() },
).catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error));
});
