// Verifies that the source URLs of a Jira issue exist for the assess-jira-implementation-readiness skill.
// Anonymous HTTP checks run here; private sources of services with a supported
// connector are returned as "connector" results for the agent to verify.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  hidesPrivateResources,
  identifySupportedService,
} from "./source-services.js";

export const REQUEST_TIMEOUT_MS = 10_000;

const LOGIN_HOSTS = new Set([
  "accounts.google.com",
  "id.atlassian.com",
  "login.microsoftonline.com",
]);
const LOGIN_PATH =
  /(^|[/_-])(log-?in|sign-?in|sign_in|sso|oauth2?|authorize)([/_.-]|$)/i;

function normalize(url) {
  if (typeof url !== "string") {
    return null;
  }
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    // Fragments are never sent to the server; they cannot be verified remotely.
    parsed.hash = "";
    return parsed.href;
  } catch {
    return null;
  }
}

async function request(fetchImpl, url, method) {
  return fetchImpl(url, {
    method,
    redirect: "follow",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

// A redirect that lands on a sign-in page means the resource requires
// authentication; the 2xx of the login page says nothing about the resource.
function isLoginRedirect(response) {
  if (!response.redirected || typeof response.url !== "string") {
    return false;
  }
  try {
    const target = new URL(response.url);
    return (
      LOGIN_HOSTS.has(target.hostname.toLowerCase()) ||
      LOGIN_PATH.test(target.pathname)
    );
  } catch {
    return false;
  }
}

function classify(url, response) {
  const loginRedirect = isLoginRedirect(response);
  const restricted =
    loginRedirect || response.status === 401 || response.status === 403;
  const base = loginRedirect
    ? { url, status: response.status, login_redirect: true }
    : { url, status: response.status };
  if (response.ok && !loginRedirect) {
    return { ...base, result: "pass" };
  }
  const supported = identifySupportedService(url);
  if (
    supported &&
    (restricted ||
      (response.status === 404 && hidesPrivateResources(supported.service)))
  ) {
    return { ...base, result: "connector", ...supported };
  }
  if (restricted) {
    // Without a supported connector a private resource cannot be read, so the
    // link is accepted while its access stays explicitly unverified.
    return { ...base, result: "pass", access: "restricted" };
  }
  return { ...base, result: "fail" };
}

async function checkUrl(url, fetchImpl) {
  try {
    let response = await request(fetchImpl, url, "HEAD");
    // Some servers reject HEAD; retry with GET before judging the URL.
    if (!response.ok) {
      response = await request(fetchImpl, url, "GET");
    }
    return classify(url, response);
  } catch (error) {
    // A network failure does not prove the document is missing.
    return { url, result: "unverifiable", status: null, reason: error.message };
  }
}

export async function checkSources(sources, fetchImpl = fetch) {
  const urls = [];
  const invalid = [];
  for (const source of sources) {
    const url = normalize(source?.url);
    if (url === null) {
      invalid.push({
        url: typeof source?.url === "string" ? source.url : null,
        result: "fail",
        status: null,
        reason: "Not an absolute http(s) URL.",
      });
    } else if (!urls.includes(url)) {
      urls.push(url);
    }
  }

  const checked = await Promise.all(
    urls.map((url) => checkUrl(url, fetchImpl)),
  );
  const results = [...invalid, ...checked];
  const outcomes = results.map(({ result }) => result);

  return {
    // Connector results stay pending until the agent verifies them, so they
    // never yield Ready on their own.
    verdict: outcomes.includes("fail")
      ? "Not ready"
      : outcomes.includes("unverifiable") || outcomes.includes("connector")
        ? "Unable to assess"
        : "Ready",
    sources: results,
  };
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log("Usage: node check-sources.js < sources.json");
    console.log('Reads a JSON array of {"url": "..."} from standard input.');
    return;
  }

  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    input += chunk;
  }

  let sources;
  try {
    sources = JSON.parse(input);
  } catch (error) {
    console.error(`Invalid sources JSON: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  if (!Array.isArray(sources)) {
    console.error("Invalid sources JSON: expected an array.");
    process.exitCode = 1;
    return;
  }

  // Exit successfully for any evaluated verdict; only invalid input is an error.
  console.log(JSON.stringify(await checkSources(sources)));
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
