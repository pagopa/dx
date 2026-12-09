import { readFile } from 'fs/promises';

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
        conflict: header[2].endsWith(SUFFIX) && CONFLICT.test(chunk.split("endgroup")[0]),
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
  const taskState = (project) => groups.get(project + SUFFIX);
  const retry = projects.filter((p) => notRun.includes(p));
  const blocking = [
    .../* @__PURE__ */ new Set([
      ...[...groups].filter(([, result]) => !result.ok && !result.conflict).map(([task]) => task),
      ...notRun.filter((p) => !projects.includes(p)),
      ...projects.filter(
        (p) => !retry.includes(p) && !taskState(p)?.ok && !taskState(p)?.conflict
      ).map((p) => p + SUFFIX)
    ])
  ];
  const conflicts = [...groups].filter(([, result]) => result.conflict && !result.ok).map(([task]) => task);
  return { blocking, conflicts, retry };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const main = async () => {
    const [logPath, projectList] = process.argv.slice(2);
    if (!logPath || !projectList) {
      console.error(
        "Usage: classify-publish-failures <log-file> <projects-csv>"
      );
      process.exitCode = 2;
      return;
    }
    const { blocking, conflicts, retry } = classifyPublishFailures(
      await readFile(logPath, "utf8"),
      projectList.split(",")
    );
    if (blocking.length > 0 || conflicts.length === 0) {
      console.error(
        `::error::Publish failed: ${blocking.join(", ") || "no already-published conflict found"}`
      );
      process.exitCode = 1;
      return;
    }
    console.log(retry.join(","));
  };
  void main().catch((error) => {
    console.error("Failed to classify Nx publish output:", error);
    process.exitCode = 1;
  });
}

export { classifyPublishFailures };
