import { describe, expect, it } from "vitest";

import { classifyPublishFailures } from "../classify-publish-failures.js";

const task = (name: string, output: string) =>
  `##[group]❌ \u001B[2m> nx run\u001B[22m ${name}:nx-release-publish\n${output}\n##[endgroup]`;
const conflict = "Failed to publish (status 409 Conflict)";

const log = (...parts: string[]) => parts.join("\n");
const summary = (failed: string[], notRun: string[] = []) =>
  log(
    "Tasks not run because their dependencies failed or --nx-bail=true:",
    "",
    ...notRun.map((t) => `- ${t}:nx-release-publish`),
    "",
    "Failed tasks:",
    "",
    ...failed.map((t) => `- ${t}:nx-release-publish`),
    "",
  );

describe("classifyPublishFailures", () => {
  it("tolerates 409 conflicts and returns the tasks not run", () => {
    const report = classifyPublishFailures(
      log(task("a", conflict), summary(["a"], ["b"])),
    );
    expect(report).toEqual({
      blocking: [],
      failed: ["a:nx-release-publish"],
      notRun: ["b"],
    });
  });

  it("reports failures that are not conflicts", () => {
    const report = classifyPublishFailures(
      log(task("a", conflict), task("c", "denied"), summary(["a", "c"])),
    );
    expect(report.blocking).toEqual(["c:nx-release-publish"]);
  });

  it("reads every summary, one per release group", () => {
    const report = classifyPublishFailures(
      log(
        task("a", conflict),
        summary(["a"]),
        task("c", "denied"),
        summary(["c"]),
      ),
    );
    expect(report.blocking).toEqual(["c:nx-release-publish"]);
  });

  it("fails closed when log groups are missing", () => {
    const report = classifyPublishFailures(
      log(conflict, "denied", summary(["a", "c"])),
    );
    expect(report.blocking).toHaveLength(2);
  });

  it("recognizes the raw group commands emitted by Nx", () => {
    const raw = task("a", conflict)
      .replace("##[group]", "::group::")
      .replace("##[endgroup]", "::endgroup::");
    expect(classifyPublishFailures(log(raw, summary(["a"]))).blocking).toEqual(
      [],
    );
  });
});
