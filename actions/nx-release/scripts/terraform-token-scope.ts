// Prints the App token scope for the selected Terraform modules, using the
// repository that @pagopa/nx-terraform exposes in the publish target metadata.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

// Names become step outputs, so nothing that could inject lines is accepted.
const GitHubName = z.string().regex(/^[\w.-]+$/, "Invalid GitHub name");

const PublishTargetSchema = z.object({
  executor: z.string().optional(),
  metadata: z.object({ repository: z.string().optional() }).optional(),
  options: z
    .object({
      githubOwner: z.string().optional(),
      useGitHubAppAuthentication: z.boolean().optional(),
    })
    .optional(),
});

export function getTerraformTokenScope(graph: unknown, projects: string[]) {
  const { nodes } = z
    .object({ graph: z.object({ nodes: z.record(z.string(), z.any()) }) })
    .parse(graph).graph;
  const publishers = projects.flatMap((project) => {
    const target = PublishTargetSchema.optional().parse(
      nodes[project]?.data?.targets?.["nx-release-publish"],
    );
    if (
      target?.executor !== "@pagopa/nx-terraform:publish" ||
      target.options?.useGitHubAppAuthentication !== true
    ) {
      return [];
    }
    const owner = target.options.githubOwner;
    const repository = target.metadata?.repository;
    if (!owner || !repository) {
      throw new Error(
        `${project} needs githubOwner and @pagopa/nx-terraform repository metadata`,
      );
    }
    return [{ owner, repository }];
  });
  if (publishers.length === 0) return undefined;

  const owners = [...new Set(publishers.map((p) => p.owner))];
  if (owners.length > 1) {
    throw new Error(
      `Terraform modules must share one GitHub owner: ${owners.join(", ")}`,
    );
  }
  const repositories = [...new Set(publishers.map((p) => p.repository))];
  [...owners, ...repositories].forEach((name) => GitHubName.parse(name));
  return { owner: owners[0], repositories };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const directory = await mkdtemp(join(tmpdir(), "nx-graph-"));
  const file = join(directory, "graph.json");
  try {
    // A file keeps plugin messages on stdout out of the JSON.
    await promisify(execFile)("npx", ["nx", "graph", `--file=${file}`]);
    const projects = z.string().min(1).parse(process.env.projects).split(",");
    const scope = getTerraformTokenScope(
      JSON.parse(await readFile(file, "utf8")),
      projects,
    );
    if (scope) {
      process.stdout.write(
        `owner=${scope.owner}\nrepositories=${scope.repositories.join(",")}\n`,
      );
    }
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}
