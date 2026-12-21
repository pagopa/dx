/**
 * Lists the distinct Azure Container Registry login servers used by the
 * selected Nx Release publishers, so the action logs in only where it pushes.
 *
 * The registry is the first segment of each project's resolved
 * `docker:push` imageName; projects without that target are ignored.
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

const ProjectSchema = z.looseObject({
  targets: z
    .looseObject({
      "docker:push": z
        .looseObject({
          options: z.looseObject({ imageName: z.string().min(1) }).optional(),
        })
        .optional(),
    })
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

/** Returns the resolved docker:push imageName from `nx show project --json`. */
export function readImageName(projectJson: unknown): string | undefined {
  const parsed = ProjectSchema.safeParse(projectJson);
  if (!parsed.success) {
    throw new Error("Unexpected Nx project JSON");
  }
  return parsed.data.targets?.["docker:push"]?.options?.imageName;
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
