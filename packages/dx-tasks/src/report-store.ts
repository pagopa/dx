/** This module stores and renders dx-tasks reports under a per-namespace directory tree. */

import fs from "node:fs/promises";
import path from "node:path";

import type { Schema } from "./validation.ts";

import { parseString } from "./validation.ts";

export type ReportFormat = "markdown";

export interface ReportNamespace<TReport = unknown> {
  name: string;
  renderers?: Partial<Record<ReportFormat, ReportRenderFn<TReport>>>;
  schema: Pick<Schema<TReport>, "parse">;
}

export interface ReportRenderContext {
  sourceUrl?: string;
}

export type ReportRenderFn<TReport> = (
  reports: readonly TReport[],
  context?: ReportRenderContext,
) => string;

interface RegisteredReportNamespace {
  name: string;
  parse: (input: unknown) => unknown;
  renderers?: Partial<
    Record<
      ReportFormat,
      (reports: readonly unknown[], context?: ReportRenderContext) => string
    >
  >;
}

const readReports = async (
  directoryPath: string,
): Promise<readonly unknown[]> => {
  let entries: string[];

  try {
    entries = await fs.readdir(directoryPath);
  } catch (cause) {
    if (
      cause instanceof Error &&
      (cause as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return [];
    }

    throw new Error(`Failed to read report directory "${directoryPath}"`, {
      cause,
    });
  }

  return Promise.all(
    entries
      .filter((entry) => entry.endsWith(".json"))
      .sort((a, b) => a.localeCompare(b))
      .map(async (fileName) => {
        const filePath = path.join(directoryPath, fileName);

        try {
          return JSON.parse(await fs.readFile(filePath, "utf8"));
        } catch (cause) {
          throw new Error(`Failed to read report file "${filePath}"`, {
            cause,
          });
        }
      }),
  );
};

export class ReportStore {
  private readonly namespaces = new Map<string, RegisteredReportNamespace>();
  private readonly rootDirectoryPath: string;

  constructor(baseDirectoryPath = process.cwd()) {
    this.rootDirectoryPath = path.join(baseDirectoryPath, ".dx-tasks");
  }

  register<TReport>(namespace: ReportNamespace<TReport>): this {
    const name = parseString(namespace.name, "namespace.name", {
      nonEmpty: true,
    });

    if (this.namespaces.has(name)) {
      throw new Error(`Report namespace "${name}" is already registered`);
    }

    const renderer = namespace.renderers?.markdown;
    this.namespaces.set(name, {
      name,
      parse: (input) => namespace.schema.parse(input),
      ...(renderer
        ? {
            renderers: {
              markdown: (reports, context) =>
                renderer(
                  reports.map((report) => namespace.schema.parse(report)),
                  context,
                ),
            },
          }
        : {}),
    });

    return this;
  }

  async render(
    format: ReportFormat = "markdown",
    context: ReportRenderContext = {},
  ): Promise<string> {
    const sections: string[] = [];

    for (const namespace of this.namespaces.values()) {
      const renderReports = namespace.renderers?.[format];

      if (!renderReports) {
        continue;
      }

      const directoryPath = path.join(this.rootDirectoryPath, namespace.name);
      const reports = await readReports(directoryPath);

      if (reports.length === 0) {
        continue;
      }

      sections.push(renderReports(reports, context));
    }

    return sections.join("\n\n");
  }

  async write(
    namespaceName: string,
    objectName: string,
    content: unknown,
  ): Promise<void> {
    const name = parseString(namespaceName, "namespaceName", {
      nonEmpty: true,
    });
    const namespace = this.namespaces.get(name);

    if (!namespace) {
      throw new Error(`Report namespace "${name}" is not registered`);
    }

    const report = namespace.parse(content);
    const directoryPath = path.join(this.rootDirectoryPath, name);
    const filePath = path.join(
      directoryPath,
      `${parseString(objectName, "objectName", { nonEmpty: true })}.json`,
    );

    try {
      await fs.mkdir(directoryPath, { recursive: true });
    } catch (cause) {
      throw new Error(
        `Failed to create reporter namespace directory "${directoryPath}"`,
        { cause },
      );
    }

    try {
      await fs.writeFile(filePath, JSON.stringify(report, null, 2), "utf8");
    } catch (cause) {
      throw new Error(`Failed to write reporter file "${filePath}"`, { cause });
    }
  }
}
