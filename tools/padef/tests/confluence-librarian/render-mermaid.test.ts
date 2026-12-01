import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";

import {
  renderFence,
  usage,
} from "../../src/confluence-librarian/render-mermaid.ts";

const bundle = fileURLToPath(
  new URL(
    "../../../../plugins/padef/skills/confluence-librarian/scripts/render-mermaid.mjs",
    import.meta.url,
  ),
);

const fence = "graph TD;A[Start]-->B{OK?};B-->|yes|C[Ship];B-->|no|D[Fix]";

test("renders a flowchart to SVG", () => {
  const diagram = renderFence(fence);

  assert.equal(diagram.type, "flowchart");
  assert.ok(diagram.width > 0 && diagram.height > 0);
  assert.match(diagram.svg, /^<svg/);
});

test("rejects text that holds no diagram", () => {
  assert.throws(() => renderFence("not a diagram"), /No diagram type detected/);
});

test("ships as a bundle that imports only Node builtins", async () => {
  const source = await readFile(bundle, "utf8");
  const specifiers = [...source.matchAll(/from\s*"([^"]+)"/g)].map(
    (match) => match[1],
  );

  assert.ok(specifiers.length > 0, "the bundle imports nothing at all");
  for (const specifier of specifiers) {
    assert.match(specifier, /^node:/);
  }
});

test("prints the usage and exits 2 without arguments", () => {
  const result = spawnSync(process.execPath, [bundle], { encoding: "utf8" });

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(usage));
});

test("renders stdin into the named file", async () => {
  const workDir = await mkdtemp(join(tmpdir(), "render-mermaid-"));
  try {
    const outPath = join(workDir, "diagram.svg");
    const result = spawnSync(process.execPath, [bundle, "-", outPath], {
      encoding: "utf8",
      input: fence,
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^rendered flowchart \d+x\d+ -> /);
    assert.match(await readFile(outPath, "utf8"), /^<svg/);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
});

test("renders a fence read from a file path", async () => {
  const workDir = await mkdtemp(join(tmpdir(), "render-mermaid-"));
  try {
    const inPath = join(workDir, "fence.mmd");
    const outPath = join(workDir, "diagram.svg");
    await writeFile(inPath, fence);

    const result = spawnSync(process.execPath, [bundle, inPath, outPath], {
      encoding: "utf8",
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(await readFile(outPath, "utf8"), /^<svg/);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
});

test("returns 1 when Mermaid input is invalid", async () => {
  const workDir = await mkdtemp(join(tmpdir(), "render-mermaid-"));
  try {
    const result = spawnSync(
      process.execPath,
      [bundle, "-", join(workDir, "diagram.svg")],
      { encoding: "utf8", input: "not a diagram" },
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /^error No diagram type detected/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
});

test("returns 1 when the input file does not exist", async () => {
  const workDir = await mkdtemp(join(tmpdir(), "render-mermaid-"));
  try {
    const result = spawnSync(
      process.execPath,
      [bundle, join(workDir, "missing.mmd"), join(workDir, "diagram.svg")],
      { encoding: "utf8" },
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /^error ENOENT/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
});

test("returns 1 when the output parent directory does not exist", async () => {
  const workDir = await mkdtemp(join(tmpdir(), "render-mermaid-"));
  try {
    const result = spawnSync(
      process.execPath,
      [bundle, "-", join(workDir, "missing", "diagram.svg")],
      { encoding: "utf8", input: fence },
    );

    assert.equal(result.status, 1);
    assert.match(result.stderr, /^error ENOENT/);
    assert.doesNotMatch(result.stderr, /\n\s+at /);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
});

test("rejects unexpected arguments with exit code 2", () => {
  const result = spawnSync(
    process.execPath,
    [bundle, "-", "diagram.svg", "extra"],
    { encoding: "utf8" },
  );

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(usage));
});
