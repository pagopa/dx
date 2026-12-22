// Local HTTP service for eval source checks: /ok and /login answer 200,
// /private answers 403, /sso redirects to /login, everything else 404.
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 8787);
const routes = {
  "/login": { status: 200, body: "sign in" },
  "/ok": { status: 200, body: "ok" },
  "/private": { status: 403, body: "forbidden" },
  "/sso": { status: 302, body: "", headers: { location: "/login" } },
};

createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  const { status, body, headers } = routes[pathname] ?? {
    status: 404,
    body: "not found",
  };
  response.writeHead(status, { "content-type": "text/plain", ...headers });
  response.end(request.method === "HEAD" ? undefined : body);
}).listen(port, "127.0.0.1");
