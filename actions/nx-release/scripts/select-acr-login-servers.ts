/**
 * Lists the distinct Azure Container Registry login servers used by the
 * selected Nx Release publishers, so the action logs in only where it pushes.
 *
 * The registry is the first segment of the imageName of each project's
 * @pagopa/nx-docker `nx-release-publish` target; other projects are ignored.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

const ACR_SUFFIX = ".azurecr.io";
const ACR_LOGIN_SERVER = /^[a-z0-9]{5,50}(-[a-z0-9]+)?\.azurecr\.io$/;

const ProjectCsvSchema = z
  .string()
  .transform((value) => value.split(",").map((project) => project.trim()))
  .pipe(z.array(z.string().min(1)).min(1));

const PUBLISH_TARGET = "nx-release-publish";
const NX_DOCKER_PUBLISH_EXECUTOR = "@pagopa/nx-docker:release-publish";

const ProjectSchema = z.looseObject({
  targets: z
    .record(
      z.string(),
      z.looseObject({
        executor: z.string().optional(),
        options: z
          .looseObject({ imageName: z.unknown().optional() })
          .optional(),
      }),
    )
    .optional(),
});

/** Parses the CSV of selected publisher projects. */
export function parseProjects(value: unknown): string[] {
  const parsed = ProjectCsvSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error("Invalid projects input: expected a non-empty CSV");
  }
  return parsed.data;
}

/**
 * Returns the image that Nx Release publishes for this project, or undefined
 * when the project does not publish through @pagopa/nx-docker.
 */
export function readImageName(projectJson: unknown): string | undefined {
  const parsed = ProjectSchema.safeParse(projectJson);
  if (!parsed.success) {
    throw new Error("Unexpected Nx project JSON");
  }
  // Only the plugin's release publisher pushes during `nx release publish`.
  // Auxiliary docker:push targets (e.g. on npm packages) and hand-written
  // targets are ignored, so they never trigger an Azure login.
  const target = parsed.data.targets?.[PUBLISH_TARGET];
  if (target?.executor !== NX_DOCKER_PUBLISH_EXECUTOR) return undefined;
  const imageName = target.options?.imageName;
  return typeof imageName === "string" && imageName.length > 0
    ? imageName
    : undefined;
}

/** Returns the distinct ACR login servers referenced by the image names. */
export function selectAcrLoginServers(
  imageNames: readonly (string | undefined)[],
): string[] {
  const servers = new Set<string>();
  for (const imageName of imageNames) {
    if (!imageName) continue;
    // The resolved imageName is "<registry>/<repository>", so its first
    // segment is the exact registry host Docker must log in to.
    const host = imageName.split("/", 1)[0];
    // Only ACR needs a login here; GHCR is handled by the existing GHCR step.
    if (!host.toLowerCase().endsWith(ACR_SUFFIX)) continue;
    // ACR login servers are lowercase and may carry a DNS hash
    // ("<name>-<hash>.azurecr.io"); reject anything else before calling az.
    if (!ACR_LOGIN_SERVER.test(host)) {
      throw new Error(`Invalid ACR login server '${host}' in '${imageName}'`);
    }
    servers.add(host);
  }
  // Apps sharing one registry need a single login.
  return [...servers].sort();
}

async function getProjectJson(project: string): Promise<unknown> {
  const { stdout } = await execFileAsync(
    "npx",
    ["nx", "show", "project", project, "--json"],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  // nx may print banner/daemon text before the JSON object.
  const jsonStart = stdout.indexOf("{");
  if (jsonStart === -1) {
    throw new Error(`nx show project ${project}: no JSON object in stdout`);
  }
  return JSON.parse(stdout.slice(jsonStart));
}

/** Main entrypoint: emits one ACR login server per line. */
async function run(): Promise<void> {
  const projects = parseProjects(process.env.projects);
  const imageNames: (string | undefined)[] = [];
  for (const project of projects) {
    imageNames.push(readImageName(await getProjectJson(project)));
  }
  const servers = selectAcrLoginServers(imageNames);
  console.error(`ACR login servers: ${servers.join(",") || "(none)"}`);
  process.stdout.write(servers.join("\n"));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err: unknown) => {
    console.error("Unexpected error in select-acr-login-servers:", err);
    process.exit(1);
  });
}
