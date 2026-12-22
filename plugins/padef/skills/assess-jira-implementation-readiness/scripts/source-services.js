// Recognizes source URLs of services that have a supported authenticated MCP
// connector (Atlassian, Slack, GitHub) and extracts the exact resource
// identifiers the agent needs to verify them through that connector.

// Keeps a segment with malformed percent-encoding as-is, so a bad escape does
// not hide the service behind a misleading lookup error.
function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function segments(url) {
  return url.pathname.split("/").filter(Boolean).map(decodeSegment);
}

function slackResource(url) {
  const parts = segments(url);
  if (parts[0] === "lists" && parts[2]) {
    const recordId = url.searchParams.get("record_id");
    return recordId
      ? { type: "list-record", list_id: parts[2], record_id: recordId }
      : { type: "list", list_id: parts[2] };
  }
  if (parts[0] === "archives" && parts[1] && /^p\d{16}$/.test(parts[2] ?? "")) {
    const ts = parts[2].slice(1);
    return {
      type: "message",
      channel_id: parts[1],
      message_ts: `${ts.slice(0, 10)}.${ts.slice(10)}`,
    };
  }
  if (parts[0] === "docs" && parts[2]) {
    return { type: "canvas", file_id: parts[2] };
  }
  if (parts[0] === "files" && parts[2]) {
    return { type: "file", file_id: parts[2] };
  }
  return null;
}

function atlassianResource(url) {
  const parts = segments(url);
  const selectedIssue = url.searchParams.get("selectedIssue");
  if (parts[0] === "browse" && parts[1]) {
    return { type: "jira-issue", issue_key: parts[1] };
  }
  if (selectedIssue) {
    return { type: "jira-issue", issue_key: selectedIssue };
  }
  const pageIndex = parts.indexOf("pages");
  if (
    parts[0] === "wiki" &&
    pageIndex > 0 &&
    /^\d+$/.test(parts[pageIndex + 1] ?? "")
  ) {
    return { type: "confluence-page", page_id: parts[pageIndex + 1] };
  }
  return null;
}

function githubResource(url) {
  const [owner, repo, kind, ...rest] = segments(url);
  if (!owner || !repo) {
    return null;
  }
  if (kind === undefined) {
    return { type: "repository", owner, repo };
  }
  if ((kind === "issues" || kind === "pull") && /^\d+$/.test(rest[0] ?? "")) {
    return {
      type: kind === "pull" ? "pull-request" : "issue",
      owner,
      repo,
      number: Number(rest[0]),
    };
  }
  if ((kind === "blob" || kind === "tree") && rest.length > 0) {
    // The ref may itself contain slashes, so the agent must resolve the split
    // between ref and path against the repository when the first guess fails.
    return { type: "file", owner, repo, ref_and_path: rest.join("/") };
  }
  return null;
}

const SERVICES = [
  {
    name: "atlassian",
    matches: (host) => host.endsWith(".atlassian.net"),
    resource: atlassianResource,
  },
  {
    name: "slack",
    matches: (host) => host === "slack.com" || host.endsWith(".slack.com"),
    resource: slackResource,
  },
  {
    name: "github",
    matches: (host) => host === "github.com" || host === "www.github.com",
    resource: githubResource,
  },
];

// Returns the supported service and resource identifiers for a URL, or null
// when the URL belongs to a service without a supported connector.
export function identifySupportedService(href) {
  const url = new URL(href);
  const service = SERVICES.find(({ matches }) =>
    matches(url.hostname.toLowerCase()),
  );
  return service
    ? { service: service.name, resource: service.resource(url) }
    : null;
}

// GitHub answers 404 rather than 401/403 to anonymous requests for private
// repositories, so a 404 does not prove that the resource is missing.
export function hidesPrivateResources(service) {
  return service === "github";
}
