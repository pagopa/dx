/**
 * Selects Nx projects that expose a requested target for the release workflow.
 *
 * Intersects Nx's target query with the versioned projects or, for manual
 * publishing, the projects in the resolved Nx release configuration.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

import { getNxProjectNames } from "./shared.js";

const TargetSchema = z.string().min(1);
const ProjectNamesSchema = z.array(z.string().min(1)).min(1);

const ResolvedReleaseConfigSchema = z.object({
  groups: z.record(z.string(), z.object({ projects: ProjectNamesSchema })),
});

const ProjectCsvSchema = z
  .string()
  .transform((value) => value.split(",").map((project) => project.trim()))
  .pipe(ProjectNamesSchema);

const SelectionInputSchema = z.object({
  projects: ProjectCsvSchema.optional(),
  target: TargetSchema,
});

export interface SelectionInput {
  readonly projects?: string[];
  readonly target: TargetName;
}

export type TargetName = z.infer<typeof TargetSchema>;

/** Validates workflow environment variables used to select release targets. */
export function parseSelectionInput(environment: unknown): SelectionInput {
  const parsed = SelectionInputSchema.safeParse(environment);
  if (!parsed.success) {
    throw new Error(
      `Invalid target selection input: ${parsed.error.issues
        .map((issue) => issue.message)
        .join(", ")}`,
    );
  }

  return {
    projects: parsed.data.projects,
    target: parsed.data.target,
  };
}

export function readResolvedReleaseProjects(stdout: string): string[] {
  const match =
    /^=+ START FINAL INTERNAL CONFIG\r?\n([\s\S]+?)^=+ END FINAL INTERNAL CONFIG$/m.exec(
      stdout,
    );
  if (!match) throw new Error("Nx did not print its resolved release config");

  const config = ResolvedReleaseConfigSchema.safeParse(JSON.parse(match[1]));
  if (!config.success) throw config.error;
  const projects = Object.values(config.data.groups).flatMap(
    (group) => group.projects,
  );
  if (!projects.length) throw new Error("No Nx release projects found");
  return projects;
}

/** Intersects target-enabled projects with the optional versioned project set. */
export function selectProjectsWithTarget(
  projectsWithTarget: string[],
  requestedProjects?: string[],
): string[] {
  if (!requestedProjects) {
    return projectsWithTarget;
  }

  return [
    ...new Set(projectsWithTarget).intersection(new Set(requestedProjects)),
  ];
}

async function getNxReleaseProjects(): Promise<string[]> {
  // Ask Nx to resolve JSONC, release groups and defaults rather than duplicating them.
  const { stdout } = await promisify(execFile)("npx", [
    "nx",
    "release",
    "--printConfig=debug",
    "--dry-run",
    "--skip-publish",
  ]);
  return readResolvedReleaseProjects(stdout);
}

/** Main entrypoint: queries Nx and emits the selected projects as CSV. */
async function run(): Promise<void> {
  const { projects, target } = parseSelectionInput({
    projects: process.env.projects,
    target: process.env.target,
  });
  const requestedProjects =
    !projects && target === "nx-release-publish"
      ? await getNxReleaseProjects()
      : projects;
  const selectedProjects = selectProjectsWithTarget(
    await getNxProjectNames(target, true),
    requestedProjects,
  );

  console.error(
    `Projects with ${target}: ${selectedProjects.join(",") || "(none)"}`,
  );
  process.stdout.write(selectedProjects.join(","));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err: unknown) => {
    console.error("Unexpected error in select-projects-with-target:", err);
    process.exit(1);
  });
}
