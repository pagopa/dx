import { execa } from "execa";
import { describe, expect, it, vi } from "vitest";

import { getActiveToolVersions } from "../mise.js";

vi.mock("execa", () => ({ execa: vi.fn() }));

const mockMiseOutput = (stdout: string) =>
  vi.mocked(execa).mockResolvedValueOnce({ stdout } as never);

describe("getActiveToolVersions", () => {
  it("maps the active tools to <tool>.version attributes", async () => {
    mockMiseOutput(
      JSON.stringify({
        act: [{ active: true, version: "0.2.89" }],
        terraform: [
          { active: false, version: "1.9.0" },
          { active: true, version: "1.11.0" },
        ],
        unused: [{ active: false, version: "2.0.0" }],
      }),
    );

    await expect(getActiveToolVersions()).resolves.toEqual({
      "act.version": "0.2.89",
      "terraform.version": "1.11.0",
    });
    expect(execa).toHaveBeenCalledWith("mise", ["list", "--current", "--json"]);
  });

  it("returns no versions when mise fails", async () => {
    vi.mocked(execa).mockRejectedValueOnce(new Error("mise not found"));

    await expect(getActiveToolVersions()).resolves.toEqual({});
  });

  it("returns no versions when the output has an unexpected shape", async () => {
    mockMiseOutput('{"act":"0.2.89"}');

    await expect(getActiveToolVersions()).resolves.toEqual({});
  });
});
