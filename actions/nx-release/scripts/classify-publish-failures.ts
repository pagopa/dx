/**
 * Given the log of a failed `nx release publish` and the CSV of projects it was
 * asked to publish, prints the CSV of projects to retry: the ones Nx did not run
 * because a dependency failed. GitHub Packages answers 409 for versions already
 * published (Nx only skips them on npmjs), so such failures are tolerated.
 *
 * Fail closed: exits 1 unless every project either succeeded, hit that conflict
 * or was not run, and at least one hit the conflict (which guarantees progress).
 */
import { readFileSync } from "node:fs";

const SUFFIX = ":nx-release-publish";
const CONFLICT = /Cannot publish over existing version/;

export function classifyPublishFailures(log: string, projects: string[]) {
  // eslint-disable-next-line no-control-regex
  const clean = log.replace(/\u001B\[[0-9;]*m/g, "");

  // Task output groups: raw `::group::` when captured from Nx, `##[group]` in
  // logs downloaded from Actions
  const groups = new Map<string, { conflict: boolean; ok: boolean; }>();
  for (const chunk of clean.split(/^(?:##\[group\]|::group::)/m)) {
    const header = /^(\S+) > nx run (\S+)/.exec(chunk);
    if (header) {
      groups.set(header[2], {
        conflict: CONFLICT.test(chunk.split("endgroup")[0]),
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

  const state = (p: string) => groups.get(p + SUFFIX);
  const retry = projects.filter((p) => notRun.includes(p));
  const blocking = projects.filter(
    (p) => !retry.includes(p) && !state(p)?.ok && !state(p)?.conflict,
  );
  const conflicts = projects.filter((p) => state(p)?.conflict && !state(p)?.ok);
  return { blocking, conflicts, retry };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { blocking, conflicts, retry } = classifyPublishFailures(
    readFileSync(process.argv[2], "utf8"),
    process.argv[3].split(","),
  );
  if (blocking.length > 0 || conflicts.length === 0) {
    console.error(
      `::error::Publish failed: ${blocking.join(", ") || "no already-published conflict found"}`,
    );
    process.exit(1);
  }
  console.log(retry.join(","));
}
