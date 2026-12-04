/**
 * Builds and persists deterministic Terraform Registry module locks for tasks.
 */

import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import {
  parseArray,
  parseRecord,
  parseString,
  ValidationError,
} from "../validation.ts";

const lockFileName = "tfmodules.lock.json";
const registryPrefix = "registry.terraform.io/";

const moduleLockFileVersion = 2 as const;

export type ModuleLock = Record<string, ModuleLockEntry>;

export interface ModuleLockChange {
  key: string;
  status: "added" | "changed" | "removed";
}

export interface ModuleLockComparison {
  changes: readonly ModuleLockChange[];
  content: string;
  formatVersion: 1 | 2;
  isDifferent: boolean;
  path: string;
}

interface ModuleLockEntry {
  hash: string;
  source: string;
}

type ModuleLockValue = ModuleLockEntry | string;

interface ModuleMetadata {
  Key: string;
  Source: string;
  Version?: string;
}
interface ReadableModuleLock {
  formatVersion: 1 | 2;
  modules: Record<string, ModuleLockValue>;
}

const hash = (content: Buffer | string) =>
  createHash("sha256").update(content).digest("hex");

const parseMetadataModule = (input: unknown, path: string): ModuleMetadata => {
  const module = parseRecord(input, path);
  const parsed: ModuleMetadata = {
    Key: parseString(module.Key, `${path}.Key`),
    Source: parseString(module.Source, `${path}.Source`),
  };
  if (module.Version !== undefined) {
    parsed.Version = parseString(module.Version, `${path}.Version`);
  }
  return parsed;
};

const parseModulesMetadata = (input: unknown, path: string) => {
  const metadata = parseRecord(input, path);
  return {
    Modules: parseArray(
      metadata.Modules,
      `${path}.Modules`,
      parseMetadataModule,
    ),
  };
};

const parseLockEntry = (
  input: unknown,
  path: string,
  strict: boolean,
): ModuleLockEntry => {
  const entry = parseRecord(input, path);

  if (
    strict &&
    Object.keys(entry).some((key) => key !== "hash" && key !== "source")
  ) {
    throw new ValidationError(`Unexpected property in ${path}`);
  }

  return {
    hash: parseString(entry.hash, `${path}.hash`),
    source: parseString(entry.source, `${path}.source`),
  };
};

const parseModuleLock = (
  input: unknown,
  path: string,
  strictEntries: boolean,
): Record<string, ModuleLockEntry> => {
  const modules = parseRecord(input, path);
  return Object.fromEntries(
    Object.entries(modules).map(([key, entry]) => [
      key,
      parseLockEntry(entry, `${path}.${key}`, strictEntries),
    ]),
  );
};

const parseVersionedLock = (input: unknown): ReadableModuleLock => {
  const lock = parseRecord(input, "lock");

  if (
    Object.keys(lock).some(
      (key) => key !== "lockFileVersion" && key !== "modules",
    )
  ) {
    throw new ValidationError("Unexpected property in lock");
  }
  if (lock.lockFileVersion !== moduleLockFileVersion) {
    throw new ValidationError(
      `Expected lock.lockFileVersion to be ${moduleLockFileVersion}`,
    );
  }

  return {
    formatVersion: moduleLockFileVersion,
    modules: parseModuleLock(lock.modules, "lock.modules", true),
  };
};

const parseLegacyLockValue = (
  input: unknown,
  path: string,
): ModuleLockValue => {
  if (typeof input === "string") {
    return input;
  }

  return parseLockEntry(input, path, false);
};

const parseLegacyLock = (input: unknown): ReadableModuleLock => {
  const lock = parseRecord(input, "lock");
  const entries = Object.entries(lock).map(([key, value]) => [
    key,
    parseLegacyLockValue(value, `lock.${key}`),
  ]);

  return {
    formatVersion: 1,
    modules: Object.fromEntries(entries),
  };
};

const parseReadableModuleLock = (input: unknown): ReadableModuleLock => {
  try {
    return parseVersionedLock(input);
  } catch (versionedError) {
    if (!(versionedError instanceof ValidationError)) {
      throw versionedError;
    }

    try {
      return parseLegacyLock(input);
    } catch (legacyError) {
      if (!(legacyError instanceof ValidationError)) {
        throw legacyError;
      }

      throw new ValidationError(
        `Invalid lock format (${versionedError instanceof Error ? versionedError.message : String(versionedError)}; ${legacyError instanceof Error ? legacyError.message : String(legacyError)})`,
      );
    }
  }
};

const isFileNotFoundError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "ENOENT";

const parseAndValidateJson = <T>(
  content: string,
  filePath: string,
  parse: (input: unknown) => T,
): T => {
  let input: unknown;
  try {
    input = JSON.parse(content);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid JSON in ${filePath}`, { cause: error });
    }
    throw error;
  }

  try {
    return parse(input);
  } catch (error) {
    if (error instanceof ValidationError) {
      throw new Error(`Invalid data in ${filePath}: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }
};

const listModuleFiles = async (
  modulePath: string,
  relativePath = "",
): Promise<string[]> => {
  const directoryPath = path.join(modulePath, relativePath);
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });
  // Match lock-modules.sh by excluding hidden entries at the module root.
  const visibleEntries =
    relativePath === ""
      ? entries.filter((entry) => !entry.name.startsWith("."))
      : entries;
  const files = await Promise.all(
    visibleEntries.map(async (entry) => {
      const entryRelativePath = path.join(relativePath, entry.name);
      if (entry.isDirectory()) {
        return listModuleFiles(modulePath, entryRelativePath);
      }
      return entry.isFile() ? [path.join(modulePath, entryRelativePath)] : [];
    }),
  );
  // Filesystem traversal order is not guaranteed; stable sorting keeps the
  // nested checksum reproducible and matches lock-modules.sh.
  return files
    .flat()
    .sort((left, right) => Buffer.from(left).compare(Buffer.from(right)));
};

export const calculateModuleHash = async (
  modulePath: string,
): Promise<string> => {
  const filePaths = await listModuleFiles(modulePath);
  const fileHashes: string[] = [];
  for (const filePath of filePaths) {
    fileHashes.push(hash(await fs.readFile(filePath)));
  }
  // Preserve the shell script's nested checksum: hash each file, then hash the
  // newline-delimited list of those checksums.
  const hashes = fileHashes.length > 0 ? fileHashes : [hash(Buffer.from(""))];
  return hash(hashes.map((fileHash) => `${fileHash}\n`).join(""));
};

const getRegistryModuleSource = (
  source: string,
  registryVersion: string | undefined,
) =>
  `https://registry.terraform.io/modules/${source.slice(registryPrefix.length)}/${registryVersion ?? "latest"}`;

const getRegistryModules = async (projectRoot: string) => {
  const metadataPath = path.join(
    projectRoot,
    ".terraform",
    "modules",
    "modules.json",
  );
  let metadata: ReturnType<typeof parseModulesMetadata> | undefined;
  try {
    const content = await fs.readFile(metadataPath, "utf8");
    metadata = parseAndValidateJson(content, metadataPath, (input) =>
      parseModulesMetadata(input, "metadata"),
    );
  } catch (error) {
    if (!isFileNotFoundError(error)) {
      throw error;
    }
  }
  // Only Registry modules have entries in this lock format; other sources are
  // intentionally left to Terraform's own dependency handling.
  return (metadata?.Modules ?? []).filter(
    (module) => module.Key !== "" && module.Source.startsWith(registryPrefix),
  );
};

const generateModuleLockEntry = async (
  modulesRoot: string,
  module: ModuleMetadata,
): Promise<[string, ModuleLockEntry]> => {
  const modulePath = path.resolve(modulesRoot, module.Key);
  // Terraform metadata is external input, so prevent a module key from
  // escaping the cache before hashing files.
  const relativeModulePath = path.relative(modulesRoot, modulePath);
  if (
    relativeModulePath === "" ||
    relativeModulePath === ".." ||
    relativeModulePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeModulePath)
  ) {
    throw new Error(
      `Invalid Terraform module key outside the module cache: ${module.Key}`,
    );
  }
  const hash = await calculateModuleHash(modulePath);
  const source = getRegistryModuleSource(module.Source, module.Version);
  return [module.Key, { hash, source }];
};

export const generateModuleLock = async (
  projectRoot: string,
): Promise<ModuleLock> => {
  const registryModules = await getRegistryModules(projectRoot);
  const modulesRoot = path.resolve(projectRoot, ".terraform", "modules");
  const entries = await Promise.all(
    registryModules.map((module) =>
      generateModuleLockEntry(modulesRoot, module),
    ),
  );
  return Object.fromEntries(entries);
};

export const serializeModuleLock = (lock: ModuleLock): string =>
  `${JSON.stringify(
    {
      lockFileVersion: moduleLockFileVersion,
      modules: lock,
    },
    undefined,
    2,
  )}\n`;

const readCurrentModuleLock = async (
  lockPath: string,
): Promise<ReadableModuleLock> => {
  try {
    const content = await fs.readFile(lockPath, "utf8");
    return parseAndValidateJson(content, lockPath, parseReadableModuleLock);
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return {
        formatVersion: moduleLockFileVersion,
        modules: {},
      };
    }
    throw error;
  }
};

const compareModuleKeys = (left: string, right: string): number =>
  Buffer.from(left).compare(Buffer.from(right));

const getEntryHash = (
  entry: ModuleLockValue | undefined,
): string | undefined => (typeof entry === "string" ? entry : entry?.hash);

const getModuleLockChanges = (
  currentLock: Record<string, ModuleLockValue>,
  generatedLock: ModuleLock,
): ModuleLockChange[] => {
  const allKeys = Array.from(
    new Set([...Object.keys(currentLock), ...Object.keys(generatedLock)]),
  ).sort(compareModuleKeys);

  return allKeys.flatMap((key): ModuleLockChange[] => {
    if (!Object.hasOwn(currentLock, key)) {
      return [{ key, status: "added" }];
    }
    if (!Object.hasOwn(generatedLock, key)) {
      return [{ key, status: "removed" }];
    }
    const currentEntry = currentLock[key];
    const generatedEntry = generatedLock[key];
    if (getEntryHash(currentEntry) !== generatedEntry.hash) {
      return [{ key, status: "changed" }];
    }
    return [];
  });
};

const preserveLockOrder = (
  currentLock: Record<string, ModuleLockValue>,
  generatedLock: ModuleLock,
  preserveEntries: boolean,
): ModuleLock => {
  // Keep existing modules in place so regenerated locks do not create noisy diffs.
  const currentKeys = Object.keys(currentLock).filter((key) =>
    Object.hasOwn(generatedLock, key),
  );
  const newKeys = Object.keys(generatedLock)
    .filter((key) => !Object.hasOwn(currentLock, key))
    .sort(compareModuleKeys);
  return Object.fromEntries(
    [...currentKeys, ...newKeys].map((key) => {
      const generatedEntry = generatedLock[key];
      const currentEntry = Object.hasOwn(currentLock, key)
        ? currentLock[key]
        : undefined;
      const entry =
        preserveEntries &&
        typeof currentEntry !== "string" &&
        currentEntry?.hash === generatedEntry.hash
          ? { hash: currentEntry.hash, source: currentEntry.source }
          : generatedEntry;
      return [key, entry];
    }),
  );
};

export const compareModuleLock = async (
  projectRoot: string,
): Promise<ModuleLockComparison> => {
  const lockPath = path.join(projectRoot, lockFileName);
  const [generatedLock, currentLock] = await Promise.all([
    generateModuleLock(projectRoot),
    readCurrentModuleLock(lockPath),
  ]);
  const orderedLock = preserveLockOrder(
    currentLock.modules,
    generatedLock,
    currentLock.formatVersion === moduleLockFileVersion,
  );
  const content = serializeModuleLock(orderedLock);
  const changes = getModuleLockChanges(currentLock.modules, generatedLock);
  return {
    changes,
    content,
    formatVersion: currentLock.formatVersion,
    isDifferent:
      currentLock.formatVersion !== moduleLockFileVersion || changes.length > 0,
    path: lockPath,
  };
};
