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

// Tasks listed as `- <task>` right after a heading of the Nx summary
const section = (lines: string[], heading: string): string[] => {
  const start = lines.findIndex((line) => line.startsWith(heading));
  if (start < 0) return [];
  const items = lines.slice(start + 1).filter((line) => line !== "");
  const end = items.findIndex((line) => !line.startsWith("- "));
  return items.slice(0, end < 0 ? undefined : end).map((line) => line.slice(2));
};

export function classifyPublishFailures(log: string) {
  // eslint-disable-next-line no-control-regex
  const lines = log.replace(/\u001B\[[0-9;]*m/g, "").split("\n");
  const groups = lines.join("\n").split("##[group]");
  const failed = section(lines, "Failed tasks:");
  const blocking = failed.filter(
    (task) =>
      !groups.some((g) => g.includes(`nx run ${task}`) && CONFLICT.test(g)),
  );
  const notRun = section(lines, "Tasks not run because").map((task) =>
    task.replace(SUFFIX, ""),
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
