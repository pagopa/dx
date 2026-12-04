/** Runs Terraform applies, masking saved-plan output while preserving interactive local applies. */

import { runCommand } from "../run-command.ts";
import {
  createSchema,
  parseOptionalString,
  parseRecord,
  parseString,
} from "../validation.ts";
import { maskOutput } from "./mask-output.ts";

export const payloadSchema = createSchema<TerraformApplyPayload>((input) => {
  const payload = parseRecord(input, "payload");
  const result: TerraformApplyPayload = {
    modulePath: parseString(payload.modulePath, "payload.modulePath", {
      nonEmpty: true,
    }),
  };
  const planFile = parseOptionalString(payload.planFile, "payload.planFile", {
    nonEmpty: true,
  });

  if (planFile !== undefined) {
    result.planFile = planFile;
  }

  return result;
});

export interface TerraformApplyPayload {
  modulePath: string;
  planFile?: string;
}

export const terraformApply = async ({
  modulePath,
  planFile,
}: TerraformApplyPayload): Promise<void> => {
  const args = planFile
    ? ["apply", "-input=false", "-no-color", "-lock-timeout=120s", planFile]
    : ["apply"];
  // Interactive Terraform prompts must be visible before the command completes.
  const result = await runCommand("terraform", args, modulePath, {}, !planFile);

  if (planFile) {
    console.log(maskOutput([result.stdout, result.stderr].join("\n").trim()));
  }

  if (result.signal) {
    throw new Error(`Terraform apply terminated by signal ${result.signal}`);
  }
  if (result.exitCode !== 0) {
    throw new Error(`Terraform apply exited with code ${result.exitCode}`);
  }
};
