import { readFileSync } from 'fs';

// scripts/classify-publish-failures.ts
var SUFFIX = ":nx-release-publish";
var CONFLICT = /status 409 Conflict|Cannot publish over existing version/;
var section = (lines, heading) => {
  const start = lines.findIndex((line) => line.startsWith(heading));
  if (start < 0) return [];
  const items = lines.slice(start + 1).filter((line) => line !== "");
  const end = items.findIndex((line) => !line.startsWith("- "));
  return items.slice(0, end < 0 ? void 0 : end).map((line) => line.slice(2));
};
function classifyPublishFailures(log) {
  const lines = log.replace(/\u001B\[[0-9;]*m/g, "").split("\n");
  const groups = lines.join("\n").split("##[group]");
  const failed = section(lines, "Failed tasks:");
  const blocking = failed.filter(
    (task) => !groups.some((g) => g.includes(`nx run ${task}`) && CONFLICT.test(g))
  );
  const notRun = section(lines, "Tasks not run because").map(
    (task) => task.replace(SUFFIX, "")
  );
  return { blocking, failed, notRun };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { blocking, failed, notRun } = classifyPublishFailures(
    readFileSync(process.argv[2], "utf8")
  );
  if (failed.length === 0 || blocking.length > 0) {
    console.error(
      `::error::Publish failed: ${blocking.join(", ") || "unrecognized failure"}`
    );
    process.exit(1);
  }
  console.log(notRun.join(","));
}

export { classifyPublishFailures };
