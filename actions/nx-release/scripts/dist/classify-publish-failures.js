import { readFileSync } from 'fs';

// scripts/classify-publish-failures.ts
var SUFFIX = ":nx-release-publish";
var CONFLICT = /status 409 Conflict|Cannot publish over existing version/;
var section = (lines, heading) => lines.flatMap((line, i) => {
  if (!line.startsWith(heading)) return [];
  const items = lines.slice(i + 1).filter((l) => l !== "");
  const end = items.findIndex((l) => !l.startsWith("- "));
  return items.slice(0, end < 0 ? void 0 : end).map((l) => l.slice(2));
});
function classifyPublishFailures(log) {
  const clean = log.replace(/\u001B\[[0-9;]*m/g, "");
  const lines = clean.split("\n");
  const outputs = new Map(
    clean.split(/^(?:##\[group\]|::group::)/m).map((chunk) => [
      /> nx run (\S+)/.exec(chunk)?.[1],
      chunk.split("endgroup")[0]
    ])
  );
  const failed = section(lines, "Failed tasks:");
  const blocking = failed.filter((t) => !CONFLICT.test(outputs.get(t) ?? ""));
  const notRun = section(lines, "Tasks not run because").map(
    (t) => t.replace(SUFFIX, "")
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
