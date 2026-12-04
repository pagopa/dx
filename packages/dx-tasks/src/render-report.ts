/** This module renders persisted dx-tasks reports and prints them to stdout. */

import type { TaskRunContext } from "./dispatcher.ts";

import { createSchema, parseEnum, parseRecord } from "./validation.ts";

export const payloadSchema = createSchema<RenderReportPayload>((input) => {
  const payload = parseRecord(input, "payload");

  return {
    format:
      payload.format === undefined
        ? "markdown"
        : parseEnum(payload.format, "payload.format", ["markdown"] as const),
  };
});

export interface RenderReportPayload {
  format?: "markdown";
}

export async function renderReport(
  { format = "markdown" }: RenderReportPayload,
  context: TaskRunContext = {},
) {
  if (!context.reports) {
    throw new Error("renderReport requires reports in the task context");
  }

  const renderedReport = await context.reports.render(format);

  console.log(renderedReport);
}
