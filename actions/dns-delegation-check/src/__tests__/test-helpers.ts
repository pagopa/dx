/**
 * @fileoverview Shared temporary-directory helpers for DNS delegation check
 * tests.
 */

import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface TempDirectory {
  path: (name: string) => string;
  writeExecutable: (name: string, content: string) => Promise<string>;
  writeFile: (name: string, content: string) => Promise<string>;
}

export const withTempDirectory = async (
  run: (temp: TempDirectory) => Promise<void>,
): Promise<void> => {
  const directory = await mkdtemp(join(tmpdir(), "dns-delegation-check-"));
  const path = (name: string): string => join(directory, name);
  const temp: TempDirectory = {
    path,
    writeExecutable: async (name, content) => {
      const target = path(name);
      await writeFile(target, content, "utf8");
      await chmod(target, 0o755);
      return target;
    },
    writeFile: async (name, content) => {
      const target = path(name);
      await writeFile(target, content, "utf8");
      return target;
    },
  };
  try {
    await run(temp);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
};
