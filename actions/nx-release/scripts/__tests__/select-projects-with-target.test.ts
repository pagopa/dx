import { describe, expect, it } from "vitest";

import {
  parseSelectionInput,
  readResolvedReleaseProjects,
  selectProjectsWithTarget,
} from "../select-projects-with-target.js";

describe("parseSelectionInput", () => {
  it("parses the target and requested project CSV", () => {
    expect(
      parseSelectionInput({
        projects: "dx-metrics, @pagopa/dx-mcpserver",
        target: "nx-release-publish",
      }),
    ).toEqual({
      projects: ["dx-metrics", "@pagopa/dx-mcpserver"],
      target: "nx-release-publish",
    });
  });

  it("rejects an empty requested-project CSV", () => {
    expect(() =>
      parseSelectionInput({
        projects: "",
        target: "build",
      }),
    ).toThrow("Invalid target selection input");
  });
});

describe("selectProjectsWithTarget", () => {
  it("returns all target-enabled projects when no projects are requested", () => {
    expect(
      selectProjectsWithTarget(["dx-metrics", "@pagopa/dx-mcpserver"]),
    ).toEqual(["dx-metrics", "@pagopa/dx-mcpserver"]);
  });

  it("intersects versioned projects with target-enabled projects", () => {
    expect(
      selectProjectsWithTarget(
        ["dx-metrics", "@pagopa/dx-mcpserver"],
        ["@pagopa/dx-mcpserver", "unpublishable-project"],
      ),
    ).toEqual(["@pagopa/dx-mcpserver"]);
  });

  it("accepts any Nx target name", () => {
    expect(
      parseSelectionInput({
        target: "custom-publisher",
      }),
    ).toEqual({
      target: "custom-publisher",
    });
  });
});

describe("readResolvedReleaseProjects", () => {
  it("selects publishers across resolved groups, not from raw group filters", () => {
    const stdout = `=== START FINAL INTERNAL CONFIG
{"groups":{"core":{"projects":["core"]},"rest":{"projects":["other","no-publisher"]}}}
=== END FINAL INTERNAL CONFIG
=== START USER CONFIG
{"groups":{"core":{"projects":["core"]},"rest":{"projects":["*","!core"]}}}
=== END USER CONFIG`;

    expect(
      selectProjectsWithTarget(
        ["core", "other", "outside-release"],
        readResolvedReleaseProjects(stdout),
      ),
    ).toEqual(["core", "other"]);
  });

  it("fails instead of treating unrecognized output as an empty release", () => {
    expect(() => readResolvedReleaseProjects("")).toThrow(
      "Nx did not print its resolved release config",
    );
  });
});
