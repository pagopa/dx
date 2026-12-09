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

// Output of each task, delimited by its log group: raw `::group::` commands
// when captured from Nx, `##[group]` in logs downloaded from Actions
const taskOutputs = (lines: string[]): Map<string, string> => {
  const outputs = new Map<string, string>();
  let current: string | undefined;
  for (const line of lines) {
    const header = /^(?:##\[group\]|::group::)\S+ > nx run (\S+)$/.exec(line);
    if (header) outputs.set((current = header[1]), "");
    else if (/^(?:##\[|::)endgroup/.test(line)) current = undefined;
    else if (current) outputs.set(current, `${outputs.get(current)}${line}\n`);
  }
  return outputs;
};

export function classifyPublishFailures(log: string) {
  // eslint-disable-next-line no-control-regex
  const lines = log.replace(/\u001B\[[0-9;]*m/g, "").split("\n");
  const outputs = taskOutputs(lines);
  const failed = section(lines, "Failed tasks:");
  // A task without a recognized output group is treated as a real failure
  const blocking = failed.filter(
    (task) => !CONFLICT.test(outputs.get(task) ?? ""),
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
