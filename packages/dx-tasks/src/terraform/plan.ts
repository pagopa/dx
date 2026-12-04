/** This module runs Terraform plans for dx-tasks without external process helpers. */

import util from "node:util";

import type { TaskRunContext } from "../dispatcher.ts";
import type { ReportNamespace, ReportRenderContext } from "../report-store.ts";
import type { ProcessResult } from "../run-command.ts";

import { runCommand } from "../run-command.ts";
import {
  createSchema,
  parseArray,
  parseBoolean,
  parseEnum,
  parseOptionalString,
  parseRecord,
  parseString,
} from "../validation.ts";
import { maskOutput } from "./mask-output.ts";

export const TERRAFORM_PLAN_NAMESPACE = "terraform-plan";

export interface TerraformPlanNotice {
  message: string;
  severity: "error" | "warning";
}

export interface TerraformPlanPayload {
  modulePath: string;
  out?: string;
  refresh?: boolean;
  report?: boolean;
  verbose?: boolean;
}

export interface TerraformPlanReport {
  modulePath: string;
  notices: readonly TerraformPlanNotice[];
  planOutput: string;
  success: boolean;
  summaryLine?: string;
}

export const payloadSchema = createSchema<TerraformPlanPayload>((input) => {
  const payload = parseRecord(input, "payload");
  const result: TerraformPlanPayload = {
    modulePath: parseString(payload.modulePath, "payload.modulePath", {
      nonEmpty: true,
    }),
    refresh:
      payload.refresh === undefined
        ? true
        : parseBoolean(payload.refresh, "payload.refresh"),
    report:
      payload.report === undefined
        ? false
        : parseBoolean(payload.report, "payload.report"),
    verbose:
      payload.verbose === undefined
        ? false
        : parseBoolean(payload.verbose, "payload.verbose"),
  };
  const out = parseOptionalString(payload.out, "payload.out", {
    nonEmpty: true,
  });

  if (out !== undefined) {
    result.out = out;
  }

  return result;
});

export const terraformPlanReportSchema = createSchema<TerraformPlanReport>(
  (input) => {
    const report = parseRecord(input, "report");
    const notices = parseArray(
      report.notices,
      "report.notices",
      (notice, path) => {
        const noticeRecord = parseRecord(notice, path);

        return {
          message: parseString(noticeRecord.message, `${path}.message`, {
            nonEmpty: true,
          }),
          severity: parseEnum(noticeRecord.severity, `${path}.severity`, [
            "warning",
            "error",
          ]),
        };
      },
    );
    const parsed: TerraformPlanReport = {
      modulePath: parseString(report.modulePath, "report.modulePath", {
        nonEmpty: true,
      }),
      notices,
      planOutput: parseString(report.planOutput, "report.planOutput"),
      success:
        report.success === undefined
          ? true
          : parseBoolean(report.success, "report.success"),
    };
    const summaryLine = parseOptionalString(
      report.summaryLine,
      "report.summaryLine",
      { nonEmpty: true },
    );

    if (summaryLine !== undefined) {
      parsed.summaryLine = summaryLine;
    }

    return parsed;
  },
);

const noPlanOutputMessage = "No plan output available.";
const terraformPlanReportSeparator = "\n\n";

const renderTerraformPlanReports = (
  reports: readonly TerraformPlanReport[],
  { sourceUrl }: ReportRenderContext = {},
): string =>
  reports
    .map((report) => renderTerraformPlanReport(report, { sourceUrl }))
    .join(terraformPlanReportSeparator)
    .trim();

const renderPlanOutputReference = (sourceUrl?: string): string => {
  const reference = sourceUrl
    ? `See the [workflow run](${sourceUrl}) logs or downloaded Terraform plan report artifacts for the complete output.`
    : "See the workflow run logs or downloaded Terraform plan report artifacts for the complete output.";

  return `> [!NOTE]\n> Full plan output is not included in this comment.\n> ${reference}`;
};

const renderTerraformPlanReport = (
  { modulePath, notices, success, summaryLine }: TerraformPlanReport,
  { sourceUrl }: { sourceUrl?: string },
): string => {
  const status = success ? "✅ Success" : "❌ Failed";
  const heading = `### Terraform Plan: \`${modulePath}\` - ${status}`;
  const renderedNotices = notices.map(renderNoticeMarkdown);
  const details = renderPlanOutputReference(sourceUrl);

  if (renderedNotices.length > 0) {
    const noticeSection = renderedNotices.join("\n\n");
    const summarySection = summaryLine ? `\n\n${summaryLine}` : "";

    return `${heading}\n${noticeSection}${summarySection}\n\n${details}`;
  }

  const summarySection = summaryLine ? `\n${summaryLine}` : "";

  return `${heading}${summarySection}\n\n${details}`;
};

export const terraformPlanReportNamespace: ReportNamespace<TerraformPlanReport> =
  {
    name: TERRAFORM_PLAN_NAMESPACE,
    renderers: {
      markdown: renderTerraformPlanReports,
    },
    schema: terraformPlanReportSchema,
  };

const isRunningInCI = (): boolean => {
  const ci = process.env.CI;

  return Boolean(ci) && ci !== "false" && ci !== "0";
};

const getMaskedOutputOrFallback = (maskedOutput: string): string =>
  maskedOutput.trim().length > 0 ? maskedOutput : noPlanOutputMessage;

const getPlanOutput = (maskedOutput: string, verbose: boolean): string => {
  if (verbose) {
    return getMaskedOutputOrFallback(maskedOutput);
  }

  const match = maskedOutput.match(
    /(?:^.*Terraform will perform the following actions:[\s\S]*|^.*Terraform planned the following actions, but then encountered a problem:[\s\S]*|^.*No changes\..*)/m,
  );

  return match?.[0] ?? getMaskedOutputOrFallback(maskedOutput);
};

const getPlanSummaryLine = (maskedOutput: string): string | undefined =>
  util.stripVTControlCharacters(maskedOutput).match(/^Plan:\s+.+$/m)?.[0];

const noticeStartPattern = /^(?:│\s*)?(Warning|Error):/;

const getNoticeSeverity = (
  line: string,
): TerraformPlanNotice["severity"] | undefined => {
  const [, severity] = noticeStartPattern.exec(line) ?? [];

  if (severity === "Warning") {
    return "warning";
  }
  if (severity === "Error") {
    return "error";
  }

  return undefined;
};

const isPlanSectionStart = (line: string): boolean =>
  /^(?:Terraform used the selected providers|Terraform will perform the following actions:|Terraform planned the following actions, but then encountered a problem:|No changes\.|Plan:\s+)/.test(
    line,
  );

const normalizeNoticeLine = (line: string): string => line.replace(/^│ ?/, "");

const getPlanNotices = (
  maskedOutput: string,
): readonly TerraformPlanNotice[] => {
  const lines = util.stripVTControlCharacters(maskedOutput).split(/\r?\n/);
  const notices: TerraformPlanNotice[] = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const severity = getNoticeSeverity(lines[lineIndex] ?? "");

    if (!severity) {
      continue;
    }

    const messageLines: string[] = [];

    for (
      let noticeLineIndex = lineIndex;
      noticeLineIndex < lines.length;
      noticeLineIndex += 1
    ) {
      const line = lines[noticeLineIndex] ?? "";
      const isFirstLine = noticeLineIndex === lineIndex;

      if (!isFirstLine && getNoticeSeverity(line)) {
        lineIndex = noticeLineIndex - 1;
        break;
      }

      if (!isFirstLine && (line === "╵" || isPlanSectionStart(line))) {
        lineIndex = noticeLineIndex - 1;
        break;
      }

      messageLines.push(normalizeNoticeLine(line));
      lineIndex = noticeLineIndex;
    }

    const message = messageLines.join("\n").trim();

    if (message.length > 0) {
      notices.push({
        message,
        severity,
      });
    }
  }

  return notices;
};

const renderNoticeMarkdown = ({ message, severity }: TerraformPlanNotice) => {
  const label = severity === "warning" ? "WARNING" : "CAUTION";
  const quotedMessage = message
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

  return `> [!${label}]\n${quotedMessage}`;
};

const getFailureMessage = (result: ProcessResult): string => {
  if (result.signal) {
    return `Terraform plan terminated by signal ${result.signal}`;
  }
  if (result.exitCode !== 0) {
    return `Terraform plan exited with code ${result.exitCode}`;
  }
  return noPlanOutputMessage;
};

const executeTerraformPlan = async (
  modulePath: string,
  env: Record<string, string>,
  verbose: boolean,
  report: boolean,
  context: TaskRunContext,
) => {
  const result = await runCommand("terraform", ["plan"], modulePath, env);

  if (result.signal) {
    throw new Error(getFailureMessage(result));
  }

  const maskedOutput = maskOutput(
    [result.stdout, result.stderr]
      .filter((output) => output.trim().length > 0)
      .join("\n"),
  );

  const planOutput = getPlanOutput(maskedOutput, verbose);
  const notices = getPlanNotices(maskedOutput);
  const summaryLine = getPlanSummaryLine(maskedOutput);

  console.log(planOutput);

  if (report && context.reports) {
    await context.reports.write(
      TERRAFORM_PLAN_NAMESPACE,
      Buffer.from(modulePath).toString("base64url"),
      {
        modulePath,
        notices,
        planOutput: util.stripVTControlCharacters(planOutput),
        success: result.exitCode === 0,
        ...(summaryLine ? { summaryLine } : {}),
      },
    );
  }

  if (result.exitCode !== 0) {
    throw new Error(getFailureMessage(result));
  }
};

export async function terraformPlan(
  {
    modulePath,
    out,
    refresh = true,
    report = false,
    verbose = false,
  }: TerraformPlanPayload,
  context: TaskRunContext = {},
) {
  const args = new Map<string, string | true>();
  const env: Record<string, string> = {};

  args.set("lock-timeout", "120s");

  if (out) {
    args.set("out", out);
  }

  if (!refresh) {
    args.set("refresh", "false");
    args.set("lock", "false");
  }

  if (!verbose) {
    env.TF_IN_AUTOMATION = "true";
  }

  if (isRunningInCI()) {
    args.set("input", "false");
    args.set("no-color", true);
    env.TF_IN_AUTOMATION = "true";
  }

  env.TF_CLI_ARGS_plan = args
    .entries()
    .reduce(
      (acc, [key, value]) =>
        `${acc}-${key}${value === true ? "" : `=${value}`} `,
      "",
    );

  await executeTerraformPlan(modulePath, env, verbose, report, context);
}
