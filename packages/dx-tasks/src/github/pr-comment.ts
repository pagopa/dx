/** This module creates GitHub PR comments as a reusable dx-tasks task. */

import { Octokit } from "octokit";

import type { TaskRunContext } from "../dispatcher.ts";

import {
  createSchema,
  parseArray,
  parseOptionalString,
  parsePositiveInteger,
  parseRecord,
  parseString,
  ValidationError,
} from "../validation.ts";

export interface PrCommentPayload {
  commentBody: string;
  footer?: string;
  githubToken?: string;
  issueNumber: number;
  owner: string;
  repo: string;
  searchPattern?: string;
  title?: string;
}

export interface PrCommentResult {
  commentId: number;
  commentUrl: string;
}

export const payloadSchema = createSchema<PrCommentPayload>((input) => {
  const payload = parseRecord(input, "payload");
  const parsed: PrCommentPayload = {
    commentBody: parseString(payload.commentBody, "payload.commentBody", {
      nonEmpty: true,
    }),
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
  const title = parseOptionalString(payload.title, "payload.title", {
    nonEmpty: true,
  });

  if (footer !== undefined) parsed.footer = footer;
  if (githubToken !== undefined) parsed.githubToken = githubToken;
  if (searchPattern !== undefined) parsed.searchPattern = searchPattern;
  if (title !== undefined) parsed.title = title;

  return parsed;
});

export interface GitHubComment {
  body?: null | string;
  id: number;
}

export interface GitHubCommentTarget {
  issueNumber: number;
  owner: string;
  repo: string;
}

export interface GitHubPrCommentClient {
  createComment: (
    target: GitHubCommentTarget,
    body: string,
  ) => Promise<PrCommentResult>;
  deleteComment: (
    owner: string,
    repo: string,
    commentId: number,
  ) => Promise<void>;
  listComments: (
    target: GitHubCommentTarget,
  ) => Promise<readonly GitHubComment[]>;
}

export type GitHubPrCommentClientFactory = (
  token: string,
) => GitHubPrCommentClient;

const parseGitHubComment = (
  input: unknown,
  path = "GitHub comment",
): GitHubComment => {
  const comment = parseRecord(input, path);
  const body = comment.body;

  if (body !== undefined && body !== null && typeof body !== "string") {
    throw new ValidationError(`Expected ${path}.body to be a string or null`);
  }

  return {
    id: parsePositiveInteger(comment.id, `${path}.id`),
    ...(body === undefined ? {} : { body }),
  };
};

const parseCreatedGitHubComment = (input: unknown) => {
  const comment = parseRecord(input, "GitHub comment");

  return {
    ...parseGitHubComment(comment),
    html_url: parseString(comment.html_url, "GitHub comment.html_url", {
      nonEmpty: true,
    }),
  };
};

class OctokitPrCommentClient implements GitHubPrCommentClient {
  private readonly octokit: Octokit;

  constructor(token: string) {
    this.octokit = new Octokit({ auth: token });
  }

  async createComment(
    { issueNumber, owner, repo }: GitHubCommentTarget,
    body: string,
  ): Promise<PrCommentResult> {
    const { data } = await this.octokit.rest.issues.createComment({
      body,
      issue_number: issueNumber,
      owner,
      repo,
    });
    const comment = parseCreatedGitHubComment(data);

    return {
      commentId: comment.id,
      commentUrl: comment.html_url,
    };
  }

  async deleteComment(
    owner: string,
    repo: string,
    commentId: number,
  ): Promise<void> {
    await this.octokit.rest.issues.deleteComment({
      comment_id: commentId,
      owner,
      repo,
    });
  }

  async listComments({
    issueNumber,
    owner,
    repo,
  }: GitHubCommentTarget): Promise<readonly GitHubComment[]> {
    const comments = await this.octokit.paginate(
      this.octokit.rest.issues.listComments,
      {
        issue_number: issueNumber,
        owner,
        per_page: 100,
        repo,
      },
    );

    return parseArray(comments, "GitHub comments", parseGitHubComment);
  }
}

const createOctokitPrCommentClient: GitHubPrCommentClientFactory = (token) =>
  new OctokitPrCommentClient(token);

const deleteMatchingComments = async (
  client: GitHubPrCommentClient,
  target: GitHubCommentTarget,
  searchPattern: string,
): Promise<void> => {
  const normalizedPattern = searchPattern.trim().toLowerCase();
  const comments = await client.listComments(target);
  const matchingComments = comments.filter((comment) =>
    (comment.body ?? "").toLowerCase().includes(normalizedPattern),
  );

  for (const comment of matchingComments) {
    await client.deleteComment(target.owner, target.repo, comment.id);
  }
};

const getGitHubToken = (githubToken?: string): string => {
  const token = githubToken ?? process.env.GITHUB_TOKEN;

  if (!token) {
    throw new Error(
      "GitHub token not found. Please provide githubToken or GITHUB_TOKEN environment variable",
    );
  }

  return token;
};

const formatCommentBody = ({
  commentBody,
  footer,
  title,
}: Pick<PrCommentPayload, "commentBody" | "footer" | "title">): string => {
  const titledBody =
    title === undefined ? commentBody : `## ${title}\n\n${commentBody}`;

  return footer === undefined
    ? titledBody
    : `${titledBody}\n\n---\n\n${footer}`;
};

export async function prComment(
  {
    commentBody,
    footer,
    githubToken,
    issueNumber,
    owner,
    repo,
    searchPattern,
    title,
  }: PrCommentPayload,
  context: TaskRunContext = {},
  createClient: GitHubPrCommentClientFactory = createOctokitPrCommentClient,
): Promise<PrCommentResult> {
  void context;

  const target = { issueNumber, owner, repo };
  const client = createClient(getGitHubToken(githubToken));

  if (searchPattern) {
    try {
      await deleteMatchingComments(client, target, searchPattern);
    } catch (error) {
      console.warn(
        `Failed to delete existing comments: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return client.createComment(
    target,
    formatCommentBody({ commentBody, footer, title }),
  );
}
