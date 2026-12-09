/**
 * Reads the captured log of a failed `nx release publish` and prints the CSV
 * of projects Nx did not run because a dependency failed, so they can be
 * retried. GitHub Packages answers 409 for versions already published (Nx only
 * skips them on npmjs): such failures are tolerated. Exits 1 on any other
 * failure, or when no failed task can be recognized.
 */
import { readFileSync } from "node:fs";

const SUFFIX = ":nx-release-publish";
const CONFLICT = /status 409 Conflict|Cannot publish over existing version/;

// Tasks listed as `- <task>` after every occurrence of a heading: Nx prints
// one summary per release group and keeps going after a failed group.
const section = (lines: string[], heading: string): string[] =>
  lines.flatMap((line, i) => {
    if (!line.startsWith(heading)) return [];
    const items = lines.slice(i + 1).filter((l) => l !== "");
    const end = items.findIndex((l) => !l.startsWith("- "));
    return items.slice(0, end < 0 ? undefined : end).map((l) => l.slice(2));
  });

export function classifyPublishFailures(log: string) {
  // eslint-disable-next-line no-control-regex
  const clean = log.replace(/\u001B\[[0-9;]*m/g, "");
  const lines = clean.split("\n");
  // Output of each task, delimited by its log group: raw `::group::` commands
  // when captured from Nx, `##[group]` in logs downloaded from Actions
  const outputs = new Map(
    clean
      .split(/^(?:##\[group\]|::group::)/m)
      .map((chunk) => [
        /> nx run (\S+)/.exec(chunk)?.[1],
        chunk.split("endgroup")[0],
      ]),
  );
  const failed = section(lines, "Failed tasks:");
  // A task without a recognized output group is treated as a real failure
  const blocking = failed.filter((t) => !CONFLICT.test(outputs.get(t) ?? ""));
  const notRun = section(lines, "Tasks not run because").map((t) =>
    t.replace(SUFFIX, ""),
  );
  return { blocking, failed, notRun };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { blocking, failed, notRun } = classifyPublishFailures(
    readFileSync(process.argv[2], "utf8"),
  );
  if (failed.length === 0 || blocking.length > 0) {
    console.error(
      `::error::Publish failed: ${blocking.join(", ") || "unrecognized failure"}`,
    );
    process.exit(1);
  }
  console.log(notRun.join(","));
}
