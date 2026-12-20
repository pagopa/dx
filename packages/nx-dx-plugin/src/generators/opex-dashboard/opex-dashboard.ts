import type { Tree } from "@nx/devkit";

import { lstat } from "node:fs/promises";
import * as path from "node:path";
import { parse } from "yaml";
import { z } from "zod/v4";

import { packageOpexDashboard } from "./opex-dashboard-cli.js";

const CONFIG_FILENAME = "config.yaml";
const HCL_FILE_PATTERN = /\.(tf|tfvars)$/;
const OPEX_ROOT = "infra/opex";
const nonEmptyStringSchema = z.string().trim().min(1);
const backendSchema = z.object({
  container_name: nonEmptyStringSchema,
  key: nonEmptyStringSchema,
  resource_group_name: nonEmptyStringSchema,
  storage_account_name: nonEmptyStringSchema,
});
const REQUIRED_BACKEND_FIELDS = Object.keys(backendSchema.shape);
const mappingSchema = z.record(z.string(), z.unknown());
const flatTerraformSchema = z.object({
  env_short: z.string(),
  prefix: z.string(),
});
const SUPPORTED_ENVIRONMENTS = new Set(["dev", "prod", "uat"]);
// @pagopa/nx-terraform treats "modules"/"_modules" roots as libraries and
// ignores "tests"/"_tests"/"examples"/"example" roots during discovery.
const RESERVED_DISCOVERY_SEGMENTS = new Set([
  "_modules",
  "_tests",
  "example",
  "examples",
  "modules",
  "tests",
]);

const isNotFoundError = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

const isSymlink = async (
  root: string,
  relativePath: string,
): Promise<boolean> => {
  try {
    return (await lstat(path.join(root, relativePath))).isSymbolicLink();
  } catch (error) {
    if (isNotFoundError(error)) {
      return false;
    }
    throw error;
  }
};

const hasSymlinkComponent = async (
  root: string,
  relativePath: string,
): Promise<boolean> => {
  let currentPath = "";
  for (const segment of relativePath.split("/").filter(Boolean)) {
    currentPath = currentPath === "" ? segment : `${currentPath}/${segment}`;
    if (await isSymlink(root, currentPath)) {
      return true;
    }
  }
  return false;
};

const isPathUnderOpex = (relativePath: string): boolean =>
  relativePath === path.posix.normalize(relativePath) &&
  relativePath.startsWith(`${OPEX_ROOT}/`) &&
  relativePath
    .split("/")
    .every((segment) => segment !== "" && segment !== "." && segment !== "..");

const hasControlCharacters = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
};

const assertSafeConfigPath = (configPath: string): void => {
  if (hasControlCharacters(configPath)) {
    throw new Error(
      `Invalid dashboard config path ${JSON.stringify(configPath)}: control characters are not allowed.`,
    );
  }
};

const assertSupportedEnvironment = (
  configPath: string,
  environment: string,
): void => {
  if (!SUPPORTED_ENVIRONMENTS.has(environment)) {
    throw new Error(
      `${configPath}: unsupported environment "${environment}". Supported environments are dev, uat, and prod.`,
    );
  }
};

const assertDashboardPathNotReserved = (
  configPath: string,
  dashboardPath: string,
): void => {
  const reservedSegment = dashboardPath
    .split("/")
    .find((segment) => SUPPORTED_ENVIRONMENTS.has(segment));
  if (reservedSegment !== undefined) {
    throw new Error(
      `${configPath}: dashboard path "${dashboardPath}" must not contain reserved environment segment "${reservedSegment}".`,
    );
  }
  const reservedDiscoverySegment = dashboardPath
    .split("/")
    .find((segment) => RESERVED_DISCOVERY_SEGMENTS.has(segment));
  if (reservedDiscoverySegment !== undefined) {
    throw new Error(
      `${configPath}: dashboard path "${dashboardPath}" must not contain reserved segment "${reservedDiscoverySegment}".`,
    );
  }
};

const assertCompleteBackend = (
  configPath: string,
  backendPath: string,
  backend: unknown,
): void => {
  const backendMapping = mappingSchema.safeParse(backend);
  if (!backendMapping.success) {
    throw new Error(
      `${configPath}: ${backendPath} is required and must define ${REQUIRED_BACKEND_FIELDS.join(", ")}.`,
    );
  }
  const parsedBackend = backendSchema.safeParse(backendMapping.data);
  if (parsedBackend.success) {
    return;
  }
  const invalidFields = [
    ...new Set(
      parsedBackend.error.issues.flatMap((issue) =>
        typeof issue.path[0] === "string" ? [issue.path[0]] : [],
      ),
    ),
  ];
  throw new Error(
    `${configPath}: ${backendPath} must define non-empty values for ${invalidFields.join(", ")}.`,
  );
};

const walkTreeFiles = async (
  tree: Tree,
  directory: string,
  skipNames: ReadonlySet<string> = new Set(),
): Promise<string[]> => {
  if (
    !tree.exists(directory) ||
    (await hasSymlinkComponent(tree.root, directory))
  ) {
    return [];
  }

  const files: string[] = [];
  const walk = async (currentDirectory: string): Promise<void> => {
    for (const child of tree.children(currentDirectory)) {
      if (skipNames.has(child)) {
        continue;
      }
      const childPath = path.posix.join(currentDirectory, child);
      if (await isSymlink(tree.root, childPath)) {
        continue;
      }
      if (tree.isFile(childPath)) {
        files.push(childPath);
      } else {
        await walk(childPath);
      }
    }
  };

  await walk(directory);
  return files;
};

const findConfigPaths = async (tree: Tree): Promise<string[]> => {
  const files = await walkTreeFiles(tree, ".opex");
  return files
    .filter((filePath) => path.posix.basename(filePath) === CONFIG_FILENAME)
    .sort();
};

interface DashboardLayout {
  readonly dashboardPath: string;
  readonly environments: readonly string[];
  readonly kind: "flat" | "multi";
}

const parseConfigLayout = (
  configPath: string,
  content: string,
): DashboardLayout => {
  let parsed: unknown;
  try {
    parsed = parse(content);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid YAML in ${configPath}: ${reason}`, {
      cause: error,
    });
  }
  const document = mappingSchema.safeParse(parsed);
  if (!document.success) {
    throw new Error(`${configPath} must contain a YAML mapping.`);
  }

  const relativeDirectory = path.posix.relative(
    ".opex",
    path.posix.dirname(configPath),
  );
  const segments =
    relativeDirectory === ""
      ? []
      : relativeDirectory.split("/").filter(Boolean);

  const terraformMapping = mappingSchema.safeParse(document.data.terraform);
  const environmentsConfig = terraformMapping.success
    ? mappingSchema.safeParse(terraformMapping.data.environments)
    : undefined;
  if (environmentsConfig?.success) {
    const configuredEnvironments = Object.entries(environmentsConfig.data).map(
      ([environment, environmentConfig]) => {
        assertSupportedEnvironment(configPath, environment);
        const parsedEnvironment = mappingSchema.safeParse(environmentConfig);
        if (!parsedEnvironment.success) {
          throw new Error(
            `${configPath}: terraform.environments.${environment} must be a mapping; omit the key to skip this environment.`,
          );
        }
        return { backend: parsedEnvironment.data.backend, environment };
      },
    );
    if (configuredEnvironments.length === 0) {
      throw new Error(
        `${configPath}: terraform.environments must configure at least one environment.`,
      );
    }
    if (relativeDirectory === "") {
      throw new Error(
        `${configPath}: expected a dashboard directory under .opex.`,
      );
    }
    assertDashboardPathNotReserved(configPath, relativeDirectory);
    for (const { backend, environment } of configuredEnvironments) {
      assertCompleteBackend(
        configPath,
        `terraform.environments.${environment}.backend`,
        backend,
      );
    }
    return {
      dashboardPath: relativeDirectory,
      environments: configuredEnvironments
        .map(({ environment }) => environment)
        .sort(),
      kind: "multi",
    };
  }

  if (terraformMapping.success && "environments" in terraformMapping.data) {
    throw new Error(`${configPath}: terraform.environments must be a mapping.`);
  }
  const flatLayoutError = `${configPath}: flat layouts require a terraform section with prefix and env_short.`;
  if (!terraformMapping.success) {
    throw new Error(flatLayoutError);
  }
  const terraform = terraformMapping.data;
  if (!flatTerraformSchema.safeParse(terraform).success) {
    throw new Error(flatLayoutError);
  }
  if (segments.length < 2) {
    throw new Error(
      `${configPath}: expected a dashboard directory and an environment directory under .opex.`,
    );
  }

  const environment = segments.at(-1) ?? "";
  assertSupportedEnvironment(configPath, environment);
  const dashboardPath = segments.slice(0, -1).join("/");
  assertDashboardPathNotReserved(configPath, dashboardPath);
  assertCompleteBackend(configPath, "terraform.backend", terraform.backend);
  return {
    dashboardPath,
    environments: [environment],
    kind: "flat",
  };
};

const GENERATED_BY = "@pagopa/nx-dx";

const generatedHeader = (configPath: string): string => {
  assertSafeConfigPath(configPath);
  return [
    `# Generated by ${GENERATED_BY} from ${configPath}.`,
    "# Do not edit manually; run `pnpm nx sync` after changing the config.",
    "",
  ].join("\n");
};

const projectNameFor = (dashboardPath: string, environment: string): string => {
  const dashboardName = dashboardPath.replaceAll("/", "-").replaceAll("_", "-");
  return `opex-${dashboardName}-${environment}`;
};

const projectJsonFor = (projectName: string): string =>
  `${JSON.stringify(
    {
      metadata: {
        generatedBy: GENERATED_BY,
      },
      name: projectName,
      targets: {
        init: {
          options: {
            args: ["-backend-config=backend.tfvars"],
          },
        },
      },
    },
    null,
    2,
  )}\n`;

const generatedMarker = "# Generated by @pagopa/nx-dx from ";

const isGeneratedHcl = (content: string): boolean =>
  content.startsWith(generatedMarker);

const isGeneratedProjectJson = (content: string): boolean => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return false;
  }
  const metadata = (parsed as { metadata?: unknown }).metadata;
  return (
    typeof metadata === "object" &&
    metadata !== null &&
    (metadata as { generatedBy?: unknown }).generatedBy === GENERATED_BY
  );
};

interface DashboardProject {
  readonly environment: string;
  readonly name: string;
  readonly projectJson: string;
  readonly root: string;
}

const dashboardProjectFor = (
  dashboardPath: string,
  environment: string,
): DashboardProject => {
  const name = projectNameFor(dashboardPath, environment);
  return {
    environment,
    name,
    projectJson: projectJsonFor(name),
    root: path.posix.join(OPEX_ROOT, dashboardPath, environment),
  };
};

const projectsForLayout = (layout: DashboardLayout): DashboardProject[] =>
  layout.environments.map((environment) =>
    dashboardProjectFor(layout.dashboardPath, environment),
  );

const targetPathsFor = (
  layout: DashboardLayout,
  configPath: string,
  relativePath: string,
  projects: readonly DashboardProject[],
): string[] => {
  if (layout.kind === "multi" && relativePath.startsWith("env/")) {
    const [, environment, ...rest] = relativePath.split("/");
    const project = projects.find(
      (candidate) => candidate.environment === environment,
    );
    if (project === undefined || rest.length === 0) {
      throw new Error(
        `${configPath}: unexpected generated environment file ${relativePath}.`,
      );
    }
    return [path.posix.join(project.root, rest.join("/"))];
  }
  return projects.map((project) => path.posix.join(project.root, relativePath));
};

const addExpectedFile = (
  expectedFiles: Map<string, string>,
  configPath: string,
  targetPath: string,
  content: string,
): void => {
  if (!isPathUnderOpex(targetPath)) {
    throw new Error(
      `${configPath}: generated file path escapes ${OPEX_ROOT}: ${targetPath}.`,
    );
  }
  if (expectedFiles.has(targetPath)) {
    throw new Error(
      `Multiple dashboard configs generate the same file: ${targetPath}.`,
    );
  }
  expectedFiles.set(targetPath, content);
};

const isOwnedGeneratedFile = (filePath: string, content: string): boolean => {
  if (HCL_FILE_PATTERN.test(filePath)) {
    return isGeneratedHcl(content);
  }
  if (path.posix.basename(filePath) === "project.json") {
    return isGeneratedProjectJson(content);
  }
  return false;
};

const cleanupStaleFiles = async (
  tree: Tree,
  expectedFiles: ReadonlyMap<string, string>,
): Promise<void> => {
  const existingFiles = await walkTreeFiles(
    tree,
    OPEX_ROOT,
    new Set([".terraform"]),
  );

  for (const filePath of existingFiles) {
    if (expectedFiles.has(filePath)) {
      continue;
    }
    const content = tree.read(filePath, "utf-8");
    if (content !== null && isOwnedGeneratedFile(filePath, content)) {
      tree.delete(filePath);
    }
  }
};

type ExpectedFileEntry = readonly [filePath: string, content: string];

const sortedExpectedEntries = (
  expectedFiles: ReadonlyMap<string, string>,
): ExpectedFileEntry[] =>
  [...expectedFiles.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  );

const assertExpectedFilesWritable = async (
  tree: Tree,
  entries: readonly ExpectedFileEntry[],
): Promise<void> => {
  for (const [filePath, content] of entries) {
    if (await hasSymlinkComponent(tree.root, filePath)) {
      throw new Error(
        `Refusing to write ${filePath}: path contains a symbolic link.`,
      );
    }
    const existing = tree.read(filePath, "utf-8");
    if (
      existing !== null &&
      existing !== content &&
      !isOwnedGeneratedFile(filePath, existing)
    ) {
      throw new Error(
        `Refusing to overwrite ${filePath}: existing file was not generated by @pagopa/nx-dx.`,
      );
    }
  }
};

const writeExpectedFiles = async (
  tree: Tree,
  entries: readonly ExpectedFileEntry[],
): Promise<void> => {
  for (const [filePath, content] of entries) {
    if (tree.read(filePath, "utf-8") !== content) {
      tree.write(filePath, content);
    }
  }
};

export async function opexDashboardGenerator(tree: Tree): Promise<void> {
  const configPaths = await findConfigPaths(tree);
  const expectedFiles = new Map<string, string>();
  const expectedProjects = new Set<string>();

  for (const configPath of configPaths) {
    assertSafeConfigPath(configPath);
    const configContent = tree.read(configPath, "utf-8");
    if (configContent === null) {
      throw new Error(`Cannot read ${configPath}.`);
    }
    const layout = parseConfigLayout(configPath, configContent);
    const files = await packageOpexDashboard({
      configContent,
      cwd: tree.root,
      sourceConfigPath: configPath,
    });
    const projects = projectsForLayout(layout);
    const header = generatedHeader(configPath);

    for (const [relativePath, fileContent] of files) {
      const content = HCL_FILE_PATTERN.test(relativePath)
        ? `${header}${fileContent}`
        : fileContent;
      for (const targetPath of targetPathsFor(
        layout,
        configPath,
        relativePath,
        projects,
      )) {
        addExpectedFile(expectedFiles, configPath, targetPath, content);
      }
    }

    for (const project of projects) {
      if (expectedProjects.has(project.name)) {
        throw new Error(
          `Multiple dashboard configs generate the same project: ${project.name}.`,
        );
      }
      expectedProjects.add(project.name);
      addExpectedFile(
        expectedFiles,
        configPath,
        `${project.root}/project.json`,
        project.projectJson,
      );
    }
  }

  const entries = sortedExpectedEntries(expectedFiles);
  await assertExpectedFilesWritable(tree, entries);
  await cleanupStaleFiles(tree, expectedFiles);
  await writeExpectedFiles(tree, entries);
}

export default opexDashboardGenerator;
