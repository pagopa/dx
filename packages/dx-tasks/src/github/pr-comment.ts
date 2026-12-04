/** This module creates GitHub PR comments as a reusable dx-tasks task. */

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

const githubApiBaseUrl = "https://api.github.com";
const githubApiOrigin = new URL(githubApiBaseUrl).origin;
const githubApiVersion = "2022-11-28";

const getIssueCommentsUrl = ({
  issueNumber,
  owner,
  repo,
}: GitHubCommentTarget): string =>
  `${githubApiBaseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/${issueNumber}/comments`;

const requestGitHubApi = async (
  token: string,
  url: string,
  {
    body,
    method = "GET",
  }: { body?: string; method?: "DELETE" | "GET" | "POST" } = {},
): Promise<Response> => {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "@pagopa/dx-tasks",
    "X-GitHub-Api-Version": githubApiVersion,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    headers,
    method,
    ...(body === undefined ? {} : { body }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(
      `GitHub API request failed (${response.status} ${response.statusText})${details ? `: ${details}` : ""}`,
    );
  }

  return response;
};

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

const parseJsonResponse = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch (cause) {
    throw new Error("GitHub API returned invalid JSON", { cause });
  }
};

const getNextPageUrl = (
  linkHeader: null | string,
  currentUrl: string,
): null | string => {
  const nextLinkHeader = (linkHeader ?? "")
    .match(/<[^>]+>[^,]*/g)
    ?.find((link) => /\brel="?next"?/.test(link));
  const nextLink = /<([^>]+)>/.exec(nextLinkHeader ?? "")?.[1];

  if (nextLink === undefined) {
    return null;
  }

  const nextUrl = new URL(nextLink, currentUrl);
  if (nextUrl.origin !== githubApiOrigin) {
    throw new Error(`GitHub API returned an unexpected pagination URL`);
  }

  return nextUrl.toString();
};

class FetchGitHubPrCommentClient implements GitHubPrCommentClient {
  constructor(private readonly token: string) {}

  async createComment(
    target: GitHubCommentTarget,
    body: string,
  ): Promise<PrCommentResult> {
    const response = await requestGitHubApi(
      this.token,
      getIssueCommentsUrl(target),
      { body: JSON.stringify({ body }), method: "POST" },
    );
    const responseBody = await parseJsonResponse(response);
    const responseRecord = parseRecord(responseBody, "GitHub API response");
    const comment = parseGitHubComment(responseRecord, "GitHub API response");
    const commentUrl = parseString(
      responseRecord.html_url,
      "GitHub API response.html_url",
      { nonEmpty: true },
    );

    return {
      commentId: comment.id,
      commentUrl,
    };
  }

  async deleteComment(
    owner: string,
    repo: string,
    commentId: number,
  ): Promise<void> {
    const url = `${githubApiBaseUrl}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues/comments/${commentId}`;
    await requestGitHubApi(this.token, url, { method: "DELETE" });
  }

  async listComments(
    target: GitHubCommentTarget,
  ): Promise<readonly GitHubComment[]> {
    const firstPageUrl = new URL(getIssueCommentsUrl(target));
    firstPageUrl.searchParams.set("per_page", "100");
    const visitedUrls = new Set<string>();
    const comments: GitHubComment[] = [];
    let pageUrl: null | string = firstPageUrl.toString();

    while (pageUrl !== null) {
      if (visitedUrls.has(pageUrl)) {
        throw new Error("GitHub API returned a repeated pagination URL");
      }
      visitedUrls.add(pageUrl);

      const response = await requestGitHubApi(this.token, pageUrl);
      comments.push(
        ...parseArray(
          await parseJsonResponse(response),
          "GitHub comments",
          parseGitHubComment,
        ),
      );
      pageUrl = getNextPageUrl(response.headers.get("link"), pageUrl);
    }

    return comments;
  }
}

const createFetchPrCommentClient: GitHubPrCommentClientFactory = (token) =>
  new FetchGitHubPrCommentClient(token);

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
  createClient: GitHubPrCommentClientFactory = createFetchPrCommentClient,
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
