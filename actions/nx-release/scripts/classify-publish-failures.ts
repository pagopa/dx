/**
 * Given the log of a failed `nx release publish` and the CSV of projects it was
 * asked to publish, prints the CSV of projects to retry: the ones Nx did not run
 * because a dependency failed. GitHub Packages answers 409 for versions already
 * published (Nx only skips them on npmjs), so such failures are tolerated.
 *
 * Fail closed: exits 1 unless every project either succeeded, hit that conflict
 * or was not run, and at least one hit the conflict (which guarantees progress).
 */
import { readFile } from "node:fs/promises";

const SUFFIX = ":nx-release-publish";
const CONFLICT = /Cannot publish over existing version/;

export function classifyPublishFailures(log: string, projects: string[]) {
  // eslint-disable-next-line no-control-regex
  const clean = log.replace(/\u001B\[[0-9;]*m/g, "");

  // Task output groups: raw `::group::` when captured from Nx, `##[group]` in
  // logs downloaded from Actions
  const groups = new Map<string, { conflict: boolean; ok: boolean }>();
  for (const chunk of clean.split(/^(?:##\[group\]|::group::)/m)) {
    const header = /^(\S+) > nx run (\S+)/.exec(chunk);
    if (header) {
      groups.set(header[2], {
        conflict:
          header[2].endsWith(SUFFIX) &&
          CONFLICT.test(chunk.split("endgroup")[0]),
        ok: header[1] === "✅",
      });
    }
  }

  const notRun: string[] = [];
  let inNotRun = false;
  for (const line of clean.split("\n")) {
    if (line.startsWith("Tasks not run because")) inNotRun = true;
    else if (line.startsWith("- ")) {
      if (inNotRun) notRun.push(line.slice(2).replace(SUFFIX, ""));
    } else if (line !== "") inNotRun = false;
  }

  const taskState = (project: string) => groups.get(project + SUFFIX);
  const retry = projects.filter((p) => notRun.includes(p));
  const blocking = [
    ...new Set([
      ...[...groups]
        .filter(([, result]) => !result.ok && !result.conflict)
        .map(([task]) => task),
      ...notRun.filter((p) => !projects.includes(p)),
      ...projects
        .filter(
          (p) =>
            !retry.includes(p) && !taskState(p)?.ok && !taskState(p)?.conflict,
        )
        .map((p) => p + SUFFIX),
    ]),
  ];
  const conflicts = [...groups]
    .filter(([, result]) => result.conflict && !result.ok)
    .map(([task]) => task);
  return { blocking, conflicts, retry };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const main = async () => {
    const [logPath, projectList] = process.argv.slice(2);
    if (!logPath || !projectList) {
      console.error(
        "Usage: classify-publish-failures <log-file> <projects-csv>",
      );
      process.exitCode = 2;
      return;
    }

    const { blocking, conflicts, retry } = classifyPublishFailures(
      await readFile(logPath, "utf8"),
      projectList.split(","),
    );
    if (blocking.length > 0 || conflicts.length === 0) {
      console.error(
        `::error::Publish failed: ${blocking.join(", ") || "no already-published conflict found"}`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(retry.join(","));
  };

  void main().catch((error: unknown) => {
    console.error("Failed to classify Nx publish output:", error);
    process.exitCode = 1;
  });
}
