import { readFileSync } from 'fs';

// scripts/classify-publish-failures.ts
var SUFFIX = ":nx-release-publish";
var CONFLICT = /Cannot publish over existing version/;
function classifyPublishFailures(log, projects) {
  const clean = log.replace(/\u001B\[[0-9;]*m/g, "");
  const groups = /* @__PURE__ */ new Map();
  for (const chunk of clean.split(/^(?:##\[group\]|::group::)/m)) {
    const header = /^(\S+) > nx run (\S+)/.exec(chunk);
    if (header) {
      groups.set(header[2], {
        conflict: CONFLICT.test(chunk.split("endgroup")[0]),
        ok: header[1] === "\u2705"
      });
    }
  }
  const notRun = [];
  let inNotRun = false;
  for (const line of clean.split("\n")) {
    if (line.startsWith("Tasks not run because")) inNotRun = true;
    else if (line.startsWith("- ")) {
      if (inNotRun) notRun.push(line.slice(2).replace(SUFFIX, ""));
    } else if (line !== "") inNotRun = false;
  }
  const state = (p) => groups.get(p + SUFFIX);
  const retry = projects.filter((p) => notRun.includes(p));
  const blocking = projects.filter(
    (p) => !retry.includes(p) && !state(p)?.ok && !state(p)?.conflict
  );
  const conflicts = projects.filter((p) => state(p)?.conflict && !state(p)?.ok);
  return { blocking, conflicts, retry };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { blocking, conflicts, retry } = classifyPublishFailures(
    readFileSync(process.argv[2], "utf8"),
    process.argv[3].split(",")
  );
  if (blocking.length > 0 || conflicts.length === 0) {
    console.error(
      `::error::Publish failed: ${blocking.join(", ") || "no already-published conflict found"}`
    );
    process.exit(1);
  }
  console.log(retry.join(","));
}

export { classifyPublishFailures };
