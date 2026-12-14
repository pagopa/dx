// Serves the actor table and same-origin state endpoints on loopback.
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

import { validLocation } from "./initiative-state.mjs";
import { RequestError } from "./request-error.mjs";

const assets = new Map([
  ["", ["index.html", "text/html; charset=utf-8"]],
  ["actors.mjs", ["actors.mjs", "text/javascript; charset=utf-8"]],
  [
    "actor-mentions.mjs",
    ["actor-mentions.mjs", "text/javascript; charset=utf-8"],
  ],
  [
    "github-repository.mjs",
    ["github-repository.mjs", "text/javascript; charset=utf-8"],
  ],
  [
    "initiative-view.mjs",
    ["initiative-view.mjs", "text/javascript; charset=utf-8"],
  ],
  ["initiatives.mjs", ["initiatives.mjs", "text/javascript; charset=utf-8"]],
  ["style.css", ["style.css", "text/css; charset=utf-8"]],
]);

export async function startServer(
  actorState,
  currentRepository,
  syncFromCode,
  findUseCases,
  initiatives = {},
) {
  const prefix = `/${randomBytes(24).toString("hex")}/`;
  const server = createServer((request, response) => {
    void handle(request, response).catch((error) => {
      response.writeHead(error instanceof RequestError ? error.status : 500, {
        "Content-Type": "application/json; charset=utf-8",
      });
      response.end(JSON.stringify({ error: error.message }));
    });
  });

  async function handle(request, response) {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    );
    if (
      request.headers.host !== new URL(origin).host ||
      !request.url.startsWith(prefix)
    ) {
      throw new RequestError(404, "Not found.");
    }
    const path = request.url.slice(prefix.length);
    if (request.method === "GET" && assets.has(path)) {
      const [file, type] = assets.get(path);
      const content = await readFile(new URL(file, import.meta.url));
      response.setHeader("Content-Type", type);
      response.end(content);
      return;
    }
    let result;
    if (request.method === "GET" && path === "actors") {
      result = { ...(await actorState.read()), currentRepository };
    } else if (request.method === "GET" && path === "initiatives") {
      if (!initiatives.state)
        throw new RequestError(503, "Initiatives are unavailable.");
      result = {
        ...(await initiatives.state.read()),
        actions: {
          import: typeof initiatives.importInitiative === "function",
          refresh: typeof initiatives.refreshInitiative === "function",
        },
      };
    } else if (
      request.method === "POST" &&
      (path === "save-actors" ||
        path === "sync-code" ||
        path === "find-use-cases" ||
        path === "generate-document" ||
        path === "import-initiative" ||
        path === "refresh-initiative")
    ) {
      if (
        request.headers.origin !== origin ||
        request.headers["x-canvas-request"] !== "1"
      ) {
        throw new RequestError(
          403,
          "Only requests from this canvas are allowed.",
        );
      }
      const input = await readInput(request);
      if (path === "save-actors") {
        result = await actorState.save(input);
      } else if (path === "generate-document") {
        result = await actorState.generateDocument(input);
      } else if (
        path === "import-initiative" ||
        path === "refresh-initiative"
      ) {
        result = await submitInitiative(path, input);
      } else {
        const submit = path === "sync-code" ? syncFromCode : findUseCases;
        if (!submit)
          throw new RequestError(503, "Investigation is unavailable.");
        if (
          !input ||
          !(input.revision === null || typeof input.revision === "string")
        ) {
          throw new RequestError(400, "A loaded state revision is required.");
        }
        result = { messageId: await submit() };
      }
    } else {
      throw new RequestError(404, "Not found.");
    }
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.end(JSON.stringify(result));
  }

  async function submitInitiative(path, input) {
    const submit =
      path === "import-initiative"
        ? initiatives.importInitiative
        : initiatives.refreshInitiative;
    if (!initiatives.state || !submit)
      throw new RequestError(503, "Initiative import is unavailable.");
    if (
      !input ||
      !(input.revision === null || typeof input.revision === "string")
    ) {
      throw new RequestError(400, "A loaded initiative revision is required.");
    }
    if (path === "import-initiative")
      return { messageId: await submit(importSources(input.sources)) };
    const current = await initiatives.state.read();
    if (
      typeof input.id !== "string" ||
      !current.state.initiatives.some((item) => item.id === input.id)
    ) {
      throw new RequestError(404, "Initiative not found. Reload the canvas.");
    }
    return { messageId: await submit(input.id) };
  }

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeIdleConnections();
      }),
    url: `${origin}${prefix}`,
  };
}

function importSources(input) {
  if (!Array.isArray(input) || input.length === 0 || input.length > 20) {
    throw new RequestError(400, "Provide one to 20 sources, one per line.");
  }
  const sources = input.map((value) =>
    typeof value === "string" ? value.trim() : value,
  );
  if (
    sources.some((location) => !validLocation(location) || /[?#]/.test(location))
  ) {
    throw new RequestError(
      400,
      "Use Jira keys, repository-relative paths, or HTTPS links without credentials, query strings, or anchors.",
    );
  }
  return [...new Set(sources)];
}

async function readInput(request) {
  if (request.headers["content-type"] !== "application/json") {
    throw new RequestError(415, "Expected application/json.");
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 32000000) throw new RequestError(413, "Request is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof SyntaxError)
      throw new RequestError(400, "Invalid JSON.");
    throw error;
  }
}
