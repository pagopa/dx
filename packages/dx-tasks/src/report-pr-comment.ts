/** This module renders persisted dx-tasks reports and posts them as GitHub PR comments. */

import type { TaskRunContext } from "./dispatcher.ts";
import type {
  GitHubPrCommentClientFactory,
  PrCommentResult,
} from "./github/pr-comment.ts";

import { prComment } from "./github/pr-comment.ts";
import {
  createSchema,
  parseEnum,
  parseOptionalString,
  parsePositiveInteger,
  parseRecord,
  parseString,
} from "./validation.ts";

export interface ReportPrCommentPayload {
  footer?: string;
  format?: "markdown";
  githubToken?: string;
  issueNumber: number;
  owner: string;
  repo: string;
  searchPattern?: string;
  sourceUrl?: string;
  title?: string;
}

export const payloadSchema = createSchema<ReportPrCommentPayload>((input) => {
  const payload = parseRecord(input, "payload");
  const parsed: ReportPrCommentPayload = {
    format:
      payload.format === undefined
        ? "markdown"
        : parseEnum(payload.format, "payload.format", ["markdown"] as const),
    issueNumber: parsePositiveInteger(
      payload.issueNumber,
      "payload.issueNumber",
    ),
    owner: parseString(payload.owner, "payload.owner", { nonEmpty: true }),
    repo: parseString(payload.repo, "payload.repo", { nonEmpty: true }),
  };

  const footer = parseOptionalString(payload.footer, "payload.footer", {
    nonEmpty: true,
  });
  const githubToken = parseOptionalString(
    payload.githubToken,
    "payload.githubToken",
    { nonEmpty: true },
  );
  const searchPattern = parseOptionalString(
    payload.searchPattern,
    "payload.searchPattern",
    { nonEmpty: true },
  );
  const sourceUrl = parseOptionalString(
    payload.sourceUrl,
    "payload.sourceUrl",
    {
      nonEmpty: true,
    },
  );
  const title = parseOptionalString(payload.title, "payload.title", {
    nonEmpty: true,
  });

  if (footer !== undefined) parsed.footer = footer;
  if (githubToken !== undefined) parsed.githubToken = githubToken;
  if (searchPattern !== undefined) parsed.searchPattern = searchPattern;
  if (sourceUrl !== undefined) parsed.sourceUrl = sourceUrl;
  if (title !== undefined) parsed.title = title;

  return parsed;
});

export async function reportPrComment(
  {
    footer,
    format = "markdown",
    githubToken,
    issueNumber,
    owner,
    repo,
    searchPattern,
    sourceUrl,
    title,
  }: ReportPrCommentPayload,
  context: TaskRunContext = {},
  createClient?: GitHubPrCommentClientFactory,
): Promise<PrCommentResult | undefined> {
  if (!context.reports) {
    throw new Error("reportPrComment requires reports in the task context");
  }

  const renderedReport = await context.reports.render(format, { sourceUrl });

  if (renderedReport.trim().length === 0) {
    return undefined;
  }

  return prComment(
    {
      commentBody: renderedReport,
      footer,
      githubToken,
      issueNumber,
      owner,
      repo,
      searchPattern,
      title,
    },
    context,
    createClient,
  );
}
