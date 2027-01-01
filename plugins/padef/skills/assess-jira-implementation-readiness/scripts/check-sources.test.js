// Exercises the source existence check without network access.
import assert from "node:assert/strict";
import { test } from "vitest";

import { checkSources } from "./check-sources.js";

function fakeFetch(handlers) {
  return async (url, { method }) => {
    const handler = handlers[url];
    if (handler instanceof Error) {
      throw handler;
    }
    const status = handler?.[method] ?? handler?.default ?? 404;
    const finalUrl = handler?.redirectTo ?? url;
    return {
      ok: status >= 200 && status < 300,
      status,
      redirected: finalUrl !== url,
      url: finalUrl,
    };
  };
}

test("passes when every URL is accessible, ignoring fragments and duplicates", async () => {
  const result = await checkSources(
    [
      { url: "https://example.org/a#one" },
      { url: "https://example.org/a#two" },
    ],
    fakeFetch({ "https://example.org/a": { default: 200 } }),
  );
  assert.deepEqual(result, {
    verdict: "Ready",
    sources: [{ url: "https://example.org/a", result: "pass", status: 200 }],
  });
});

test("falls back to GET when HEAD is rejected", async () => {
  const result = await checkSources(
    [{ url: "https://example.org/a" }],
    fakeFetch({ "https://example.org/a": { HEAD: 405, GET: 200 } }),
  );
  assert.equal(result.verdict, "Ready");
});

test("fails on non-2xx responses other than access denials", async () => {
  for (const status of [404, 500]) {
    const result = await checkSources(
      [{ url: "https://example.org/a" }],
      fakeFetch({ "https://example.org/a": { default: status } }),
    );
    assert.equal(result.verdict, "Not ready");
    assert.equal(result.sources[0].status, status);
  }
});

test("accepts private links of services without a supported connector as restricted", async () => {
  for (const status of [401, 403]) {
    const result = await checkSources(
      [{ url: "https://docs.google.com/document/d/abc/edit" }],
      fakeFetch({
        "https://docs.google.com/document/d/abc/edit": { default: status },
      }),
    );
    assert.deepEqual(result, {
      verdict: "Ready",
      sources: [
        {
          url: "https://docs.google.com/document/d/abc/edit",
          result: "pass",
          status,
          access: "restricted",
        },
      ],
    });
  }
});

test("treats a redirect to a sign-in page as restricted, not as a 2xx pass", async () => {
  const url = "https://pagopa.fellow.app/meetings/123";
  const result = await checkSources(
    [{ url }],
    fakeFetch({
      [url]: { default: 200, redirectTo: "https://pagopa.fellow.app/login" },
    }),
  );
  assert.deepEqual(result.sources, [
    {
      url,
      result: "pass",
      status: 200,
      login_redirect: true,
      access: "restricted",
    },
  ]);
});

test("does not treat ordinary redirects as sign-in pages", async () => {
  const result = await checkSources(
    [{ url: "https://example.org/old" }],
    fakeFetch({
      "https://example.org/old": {
        default: 200,
        redirectTo: "https://example.org/new",
      },
    }),
  );
  assert.deepEqual(result.sources, [
    { url: "https://example.org/old", result: "pass", status: 200 },
  ]);
});

test("returns private sources of supported services for connector verification", async () => {
  const slack =
    "https://pagopaspa.slack.com/lists/TQSBH3ZS4/F081JF4MC78?record_id=Rec0CJBMQHZC6";
  const jira = "https://pagopa.atlassian.net/browse/CES-1894";
  const confluence =
    "https://pagopa.atlassian.net/wiki/spaces/DX/pages/123456/Title";
  const result = await checkSources(
    [{ url: slack }, { url: jira }, { url: confluence }],
    fakeFetch({
      [slack]: { default: 403 },
      [jira]: {
        default: 200,
        redirectTo: "https://id.atlassian.com/login?continue=x",
      },
      [confluence]: { default: 401 },
    }),
  );
  assert.equal(result.verdict, "Unable to assess");
  assert.deepEqual(
    result.sources.map(({ result, service, resource }) => ({
      result,
      service,
      resource,
    })),
    [
      {
        result: "connector",
        service: "slack",
        resource: {
          type: "list-record",
          list_id: "F081JF4MC78",
          record_id: "Rec0CJBMQHZC6",
        },
      },
      {
        result: "connector",
        service: "atlassian",
        resource: { type: "jira-issue", issue_key: "CES-1894" },
      },
      {
        result: "connector",
        service: "atlassian",
        resource: { type: "confluence-page", page_id: "123456" },
      },
    ],
  );
});

test("routes a supported source with malformed path encoding to the connector", async () => {
  const url = "https://pagopaspa.slack.com/lists/T1/%E0%A4%A?record_id=Rec1";
  const result = await checkSources(
    [{ url }],
    fakeFetch({ [url]: { default: 403 } }),
  );
  assert.equal(result.sources[0].result, "connector");
  assert.equal(result.sources[0].service, "slack");
});

test("routes GitHub 404s to the connector because private repositories answer 404", async () => {
  const url = "https://github.com/pagopa/private/blob/main/docs/adr.md";
  const result = await checkSources(
    [{ url }],
    fakeFetch({ [url]: { default: 404 } }),
  );
  assert.deepEqual(result.sources, [
    {
      url,
      status: 404,
      result: "connector",
      service: "github",
      resource: {
        type: "file",
        owner: "pagopa",
        repo: "private",
        ref_and_path: "main/docs/adr.md",
      },
    },
  ]);
});

test("keeps a 404 on a supported service other than GitHub as a failure", async () => {
  const url = "https://pagopa.atlassian.net/browse/CES-0";
  const result = await checkSources(
    [{ url }],
    fakeFetch({ [url]: { default: 404 } }),
  );
  assert.equal(result.verdict, "Not ready");
  assert.equal(result.sources[0].result, "fail");
});

test("passes public pages of supported services without a connector", async () => {
  const url = "https://github.com/pagopa/dx";
  const result = await checkSources(
    [{ url }],
    fakeFetch({ [url]: { default: 200 } }),
  );
  assert.deepEqual(result, {
    verdict: "Ready",
    sources: [{ url, result: "pass", status: 200 }],
  });
});

test("fails on a non-http URL", async () => {
  const result = await checkSources(
    [{ url: "ftp://example.org/a" }],
    fakeFetch({}),
  );
  assert.equal(result.verdict, "Not ready");
});

test("network errors are unverifiable and yield to a failure", async () => {
  const handlers = {
    "https://example.org/a": new Error("getaddrinfo ENOTFOUND"),
    "https://example.org/b": { default: 404 },
  };
  const unverifiable = await checkSources(
    [{ url: "https://example.org/a" }],
    fakeFetch(handlers),
  );
  assert.equal(unverifiable.verdict, "Unable to assess");

  const failed = await checkSources(
    [{ url: "https://example.org/a" }, { url: "https://example.org/b" }],
    fakeFetch(handlers),
  );
  assert.equal(failed.verdict, "Not ready");
});
