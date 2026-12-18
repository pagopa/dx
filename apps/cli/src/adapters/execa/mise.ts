import { execa } from "execa";
import { z } from "zod";

const miseListSchema = z.record(
  z.string(),
  z.array(z.object({ active: z.boolean(), version: z.string() })),
);

/**
 * Returns the versions of the tools currently active in mise, keyed as
 * `<tool>.version`, to be attached to the telemetry span.
 *
 * Best effort: when mise is missing or its output is unexpected, no versions
 * are reported.
 */
export const getActiveToolVersions = async (): Promise<
  Record<string, string>
> => {
  try {
    const { stdout } = await execa("mise", ["list", "--current", "--json"]);
    const tools = miseListSchema.parse(JSON.parse(stdout));
    return Object.fromEntries(
      Object.entries(tools).flatMap(([tool, installs]) =>
        installs
          .filter(({ active }) => active)
          .map(({ version }) => [`${tool}.version`, version] as const),
      ),
    );
  } catch {
    return {};
  }
};
