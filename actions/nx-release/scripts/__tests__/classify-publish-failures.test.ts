import { describe, expect, it } from "vitest";

import { classifyPublishFailures } from "../classify-publish-failures.js";

const conflict = "Cannot publish over existing version";
const task = (name: string, symbol: string, output = "") =>
  `##[group]${symbol} \u001B[2m> nx run\u001B[22m ${name}:nx-release-publish\n${output}\n##[endgroup]`;
const notRun = (...names: string[]) =>
  [
    "Tasks not run because their dependencies failed:",
    "",
    ...names.map((n) => `- ${n}:nx-release-publish`),
  ].join("\n");
const run = (log: string[], projects: string[]) =>
  classifyPublishFailures(log.join("\n"), projects);

describe("classifyPublishFailures", () => {
  it("tolerates conflicts and returns the projects to retry", () => {
    expect(
      run(
        [task("a", "❌", conflict), task("b", "✅"), notRun("c")],
        ["a", "b", "c"],
      ),
    ).toEqual({
      blocking: [],
      conflicts: ["a:nx-release-publish"],
      retry: ["c"],
    });
  });

  it("blocks failures that are not conflicts", () => {
    expect(
      run([task("a", "❌", conflict), task("c", "❌", "denied")], ["a", "c"])
        .blocking,
    ).toEqual(["c:nx-release-publish"]);
  });

  it("blocks failures from tasks outside the selected projects", () => {
    expect(
      run(
        [
          task("a", "❌", conflict),
          task("dependency", "❌", "E403"),
          notRun("b"),
        ],
        ["a", "b"],
      ),
    ).toEqual({
      blocking: ["dependency:nx-release-publish"],
      conflicts: ["a:nx-release-publish"],
      retry: ["b"],
    });
  });

  it("blocks projects that left no trace in the log", () => {
    expect(run([task("a", "❌", conflict)], ["a", "z"]).blocking).toEqual([
      "z:nx-release-publish",
    ]);
  });

  it("recognizes the raw group commands emitted by Nx", () => {
    const raw = task("a", "❌", conflict)
      .replace("##[group]", "::group::")
      .replace("##[endgroup]", "::endgroup::");
    expect(run([raw], ["a"]).conflicts).toEqual(["a:nx-release-publish"]);
  });
});
