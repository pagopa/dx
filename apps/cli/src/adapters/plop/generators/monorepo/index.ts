import { type NodePlopAPI } from "node-plop";

import { setFormatGeneratedCodeAction } from "../../actions/format-generated-code.js";
import setSetupWorkspaceTools from "../../actions/setup-workspace-tools.js";
import getActions from "./actions.js";
import getPrompts, { Payload, payloadSchema } from "./prompts.js";

export const PLOP_MONOREPO_GENERATOR_NAME = "DX_Monorepo";
export { Payload, payloadSchema };

export default function (
  plop: NodePlopAPI,
  templatesPath: string,
  initialAnswers: Partial<Payload> = {},
) {
  setSetupWorkspaceTools(plop);
  setFormatGeneratedCodeAction(plop);
  plop.setGenerator(PLOP_MONOREPO_GENERATOR_NAME, {
    actions: getActions(templatesPath),
    description: "A scaffold for a monorepo repository",
    prompts: getPrompts(initialAnswers),
  });
}
