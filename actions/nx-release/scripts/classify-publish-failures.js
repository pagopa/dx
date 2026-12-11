/**
 * Retries only projects that Nx did not run after an already-published conflict.
 * Any other failure or unaccounted-for project blocks tag and release sync.
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";

const SUFFIX = ":nx-release-publish";
const CONFLICT = /Cannot publish over existing version/;

/** @param {string} log @param {string[]} projects */
export function classifyPublishFailures(log, projects) {
  const clean = stripVTControlCharacters(log);
  const pending = new Set(projects.map((project) => project + SUFFIX));
  const blocking = [];
  const conflicts = [];
  /** @type {Set<string>} */
  const skipped = new Set();

  // Nx emits raw workflow commands; downloaded Actions logs use ##[group].
  for (const chunk of clean.split(/^(?:##\[group\]|::group::)/m)) {
    const header = /^(\S+) > nx run (\S+)/.exec(chunk);
    if (!header) continue;
    const [, status, task] = header;
    pending.delete(task);
    if (
      status === "❌" &&
      task.endsWith(SUFFIX) &&
      CONFLICT.test(chunk.split(/^(?:##\[endgroup\]|::endgroup::)/m)[0])
    ) {
      conflicts.push(task);
    } else if (status !== "✅" && status !== "🔁") {
      blocking.push(task);
    }
  }

  let inNotRun = false;
  for (const line of clean.split(/\r?\n/)) {
    if (line.startsWith("Tasks not run because")) inNotRun = true;
    else if (inNotRun && line.startsWith("- ")) {
      const task = line.slice(2);
      if (pending.delete(task)) skipped.add(task);
      else blocking.push(task);
    } else if (line !== "") inNotRun = false;
  }

  return {
    blocking: [...new Set([...blocking, ...pending])],
    conflicts,
    retry: projects.filter((project) => skipped.has(project + SUFFIX)),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const [logPath, projectList] = process.argv.slice(2);
    if (!logPath || !projectList) {
      throw new Error(
        "Usage: classify-publish-failures <log-file> <projects-csv>",
      );
    }

    const { blocking, conflicts, retry } = classifyPublishFailures(
      await readFile(logPath, "utf8"),
      projectList.split(","),
    );
    if (blocking.length > 0 || conflicts.length === 0) {
      throw new Error(
        blocking.join(", ") || "no already-published conflict found",
      );
    }
    console.log(retry.join(","));
  } catch (error) {
    console.error("::error::Publish failed:", error);
    process.exitCode = 1;
  }
}
