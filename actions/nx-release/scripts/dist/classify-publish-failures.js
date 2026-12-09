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
var taskOutputs = (lines) => {
  const outputs = /* @__PURE__ */ new Map();
  let current;
  for (const line of lines) {
    const header = /^(?:##\[group\]|::group::)\S+ > nx run (\S+)$/.exec(line);
    if (header) outputs.set(current = header[1], "");
    else if (/^(?:##\[|::)endgroup/.test(line)) current = void 0;
    else if (current) outputs.set(current, `${outputs.get(current)}${line}
`);
  }
  return outputs;
};
function classifyPublishFailures(log) {
  const lines = log.replace(/\u001B\[[0-9;]*m/g, "").split("\n");
  const outputs = taskOutputs(lines);
  const failed = section(lines, "Failed tasks:");
  const blocking = failed.filter(
    (task) => !CONFLICT.test(outputs.get(task) ?? "")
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
