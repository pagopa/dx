import { okAsync } from "neverthrow";
import { describe, expect, it } from "vitest";

import { getInfo } from "../info.js";
import { makeMockDependencies, makeMockRepositoryRoot } from "./data.js";

describe("getInfo", () => {
  describe("packageManager", () => {
    it("should return default packageManager (npm) when no lock file is present", async () => {
      const mockDependencies = makeMockDependencies();
      const repositoryRoot = makeMockRepositoryRoot();
      mockDependencies.repositoryReader.findRepositoryRoot.mockReturnValue(
        okAsync(repositoryRoot),
      );
      mockDependencies.repositoryReader.fileExists.mockReturnValue(
        okAsync(false),
      );

      const result = await getInfo(mockDependencies)();
      expect(result.packageManager).toStrictEqual("npm");

      expect(mockDependencies.repositoryReader.fileExists).nthCalledWith(
        1,
        "a/repo/root/pnpm-lock.yaml",
      );
      expect(mockDependencies.repositoryReader.fileExists).nthCalledWith(
        2,
        "a/repo/root/yarn.lock",
      );
      expect(mockDependencies.repositoryReader.fileExists).nthCalledWith(
        3,
        "a/repo/root/package-lock.json",
      );
    });

    it("should return yarn when yarn.lock is present", async () => {
      const mockDependencies = makeMockDependencies();
      mockDependencies.repositoryReader.fileExists
        .mockReturnValueOnce(
          okAsync(false), // pnpm lock file does not exist
        )
        .mockReturnValueOnce(okAsync(true)); // yarn lock file exists

      const repositoryRoot = makeMockRepositoryRoot();
      mockDependencies.repositoryReader.findRepositoryRoot.mockReturnValue(
        okAsync(repositoryRoot),
      );
      const result = await getInfo(mockDependencies)();
      expect(result.packageManager).toStrictEqual("yarn");

      expect(mockDependencies.repositoryReader.fileExists).nthCalledWith(
        1,
        "a/repo/root/pnpm-lock.yaml",
      );
      expect(mockDependencies.repositoryReader.fileExists).nthCalledWith(
        2,
        "a/repo/root/yarn.lock",
      );
      expect(
        mockDependencies.repositoryReader.fileExists,
      ).not.toHaveBeenCalledWith("a/repo/root/package-lock.json");
    });
  });

  it("should return pnpm when pnpm-lock.yaml is present", async () => {
    const mockDependencies = makeMockDependencies();
    mockDependencies.repositoryReader.findRepositoryRoot.mockReturnValue(
      okAsync(makeMockRepositoryRoot()),
    );
    mockDependencies.repositoryReader.fileExists.mockReturnValueOnce(
      okAsync(true),
    );

    const result = await getInfo(mockDependencies)();
    expect(result).toStrictEqual({ packageManager: "pnpm" });
  });
});
