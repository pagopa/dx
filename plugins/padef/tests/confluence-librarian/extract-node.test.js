// Exercises extraction of complete nodes from a Confluence HTML baseline.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "vitest";

import {
  anchorOf,
  describeMatches,
  findElements,
  scanHtml,
  unwrapBody,
} from "../../skills/confluence-librarian/scripts/extract-node.js";

const script = fileURLToPath(
  new URL(
    "../../skills/confluence-librarian/scripts/extract-node.js",
    import.meta.url,
  ),
);
const baseline = [
  '<div data-type="panel-info" data-local-id="panel-1">',
  "  <p>rollout date is set on the PRD.</p>",
  "</div>",
  '<section data-local-id="sec-2">',
  "  <h2>Rollout</h2>",
  '  <details data-local-id="expand-3"><summary>Mermaid source</summary>',
  '    <pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>',
  "  </details>",
  "  <p>Rollout window: 10 days, with <strong>rollout date</strong> tracked.</p>",
  '  <p title="panel-scoped-note">Attribute text is not body text.</p>',
  "  <br><img src=x.png><p>After void elements.</p>",
  "</section>",
  '<div data-type="panel-warning" data-local-id="panel-4">',
  "<p>Rollout stops on error.</p>",
  "</div>",
  '<script>var rollout = "rollout date";</script>',
].join("\n");

test("keeps nesting intact across comments, void elements and raw text", () => {
  const html = `${baseline}\n<!-- <div> -->`;
  const { elements } = scanHtml(html);
  const details = elements.find((element) => element.localId === "expand-3");
  assert.equal(details.tag, "details");
  assert.equal(
    html.slice(details.start, details.end),
    '<details data-local-id="expand-3"><summary>Mermaid source</summary>\n' +
      '    <pre><code class="language-mermaid">graph TD; A--&gt;B;</code></pre>\n' +
      "  </details>",
  );
  const panel = elements.find((element) => element.localId === "panel-1");
  assert.equal(panel.end - panel.start > 0, true);
  assert.equal(
    elements.some((element) => element.tag === "script"),
    true,
  );
});

test("bounds an unclosed inner element at the container close", () => {
  const html = "<div><p>hello</div>";
  const { elements } = scanHtml(html);
  const inner = elements.find((element) => element.tag === "p");

  assert.notEqual(inner.end, null);
  assert.equal(html.slice(inner.start, inner.end), "<p>hello");
});

test("keeps a stray less-than sign as text inside its paragraph", () => {
  const html = "<p>a < 5</p>";
  const { elements } = scanHtml(html);
  const paragraph = elements.find((element) => element.tag === "p");
  const { matches } = findElements(html, { text: "a < 5" });

  assert.equal(html.slice(paragraph.start, paragraph.end), html);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].tag, paragraph.tag);
  assert.equal(matches[0].start, paragraph.start);
  assert.equal(matches[0].end, paragraph.end);
});

test("keeps a bare less-than sign before a word as text", () => {
  for (const html of ["<p>a < b</p>", "<p>a < b, it's ok</p>"]) {
    const { elements } = scanHtml(html);
    const paragraph = elements.find((element) => element.tag === "p");
    const { matches } = findElements(html, {
      text: html.slice("<p>".length, -"</p>".length),
    });

    assert.equal(html.slice(paragraph.start, paragraph.end), html);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].tag, "p");
  }
});

test("does not mistake a raw-text tag-name prefix for its closing tag", () => {
  const html =
    "<script>const text = '</scripture><p>not markup</p>';</script>" +
    "<p>real markup</p>";
  const { elements } = scanHtml(html);

  assert.deepEqual(
    elements.map((element) => element.tag),
    ["script", "p"],
  );
  assert.equal(
    html.slice(elements[1].start, elements[1].end),
    "<p>real markup</p>",
  );
});

test("does not include the self-closing slash in unquoted attribute values", () => {
  const { elements } = scanHtml("<x data-local-id=target/><p>after</p>");

  assert.equal(elements[0].localId, "target");
});

test("selects a node by data-local-id and prints the whole element", () => {
  const { matches } = findElements(baseline, { localId: "sec-2" });
  assert.equal(matches.length, 1);
  const output = describeMatches(baseline, matches);
  assert.match(output, /^match 1\/1 — <section> — chars \d+-\d+ \(\d+\) — /);
  assert.match(output, /path: section\[local-id=sec-2\]/);
  assert.match(output, /data-local-id=sec-2/);
  assert.match(output, /<p>After void elements\.<\/p>/);
  assert.match(output, /<\/section>$/);
});

test("selects the innermost element holding a text needle", () => {
  const { matches } = findElements(baseline, { text: "Rollout window" });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].tag, "p");
  assert.equal(
    baseline.slice(matches[0].start, matches[0].end),
    "<p>Rollout window: 10 days, with <strong>rollout date</strong> tracked.</p>",
  );
  assert.match(describeMatches(baseline, matches), /section\[local-id=sec-2\]/);
});

test("ignores needles in attributes and raw text", () => {
  assert.equal(
    findElements(baseline, { text: "panel-scoped-note" }).matches.length,
    0,
  );
  assert.equal(
    findElements(baseline, { text: "var rollout" }).matches.length,
    0,
  );
  const body = findElements(baseline, { text: "Attribute text" });
  assert.equal(body.matches.length, 1);
  assert.equal(body.matches[0].tag, "p");
});

test("surfaces ambiguity instead of truncating a match", () => {
  const { matches } = findElements(baseline, { text: "rollout date" });
  assert.equal(matches.length, 2);
  const output = describeMatches(baseline, matches);
  assert.match(output, /match 1\/2/);
  assert.match(output, /match 2\/2 — <strong>/);
});

test("keeps an ancestor that holds a separate occurrence of the needle", () => {
  const html =
    '<p data-local-id="p1">rollout date (current); previous ' +
    '<strong data-local-id="s1">rollout date</strong></p>';
  const { matches } = findElements(html, { text: "rollout date" });
  assert.equal(matches.length, 2);
  assert.deepEqual(matches.map((element) => element.localId).sort(), [
    "p1",
    "s1",
  ]);

  const covered = findElements("<p><strong>rollout date</strong> tail</p>", {
    text: "rollout date",
  });
  assert.equal(covered.matches.length, 1);
  assert.equal(covered.matches[0].tag, "strong");
});

test("exits with ambiguity when multiple matches are not explicitly requested", () => {
  const html =
    '<p data-local-id="p1">rollout date (current); previous ' +
    '<strong data-local-id="s1">rollout date</strong></p>';
  const run = spawnSync(
    process.execPath,
    [script, "-", "--text", "rollout date"],
    { encoding: "utf8", input: html },
  );
  assert.equal(run.status, 2);
  assert.match(run.stdout, /Ambiguous: 2 elements match/);
  assert.match(run.stdout, /p\[local-id=p1\]/);
  assert.match(run.stdout, /strong\[local-id=s1\]/);
});

test("returns all matches without ambiguity for --all", () => {
  const run = spawnSync(
    process.execPath,
    [script, "-", "--text", "rollout date", "--all"],
    { encoding: "utf8", input: baseline },
  );

  assert.equal(run.status, 0);
  assert.match(run.stdout, /match 1\/2/);
  assert.match(run.stdout, /match 2\/2/);
});

test("lists all matches without ambiguity for --list", () => {
  const run = spawnSync(
    process.execPath,
    [script, "-", "--text", "rollout date", "--list"],
    { encoding: "utf8", input: baseline },
  );

  assert.equal(run.status, 0);
  assert.match(run.stdout, /^1\/2 /);
  assert.match(run.stdout, /\n2\/2 /);
  assert.doesNotMatch(run.stdout, /Ambiguous:/);
});

test("--json returns all matches with exit code 0", () => {
  const run = spawnSync(
    process.execPath,
    [script, "-", "--text", "rollout date", "--json"],
    { encoding: "utf8", input: baseline },
  );

  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).length, 2);
});

test("reports the nearest addressable ancestor for a text hit", () => {
  const { matches } = findElements(baseline, { text: "Rollout window" });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].localId, undefined);
  assert.equal(anchorOf(matches[0]).localId, "sec-2");
  const output = describeMatches(baseline, matches);
  assert.match(
    output,
    /data-local-id=\(none\) — anchor=section\[local-id=sec-2\] chars \d+-\d+/,
  );
  assert.doesNotMatch(output, /^note:/m);
});

test("reports a self anchor when the hit is already addressable", () => {
  const { matches } = findElements(baseline, { localId: "panel-4" });
  assert.equal(anchorOf(matches[0]), matches[0]);
  assert.match(
    describeMatches(baseline, matches),
    /data-local-id=panel-4 — anchor=self/,
  );
});

test("flags matches without any addressable ancestor", () => {
  const html = "<div><p>nowhere addressable</p></div>";
  const { matches } = findElements(html, { text: "nowhere addressable" });
  assert.equal(anchorOf(matches[0]), null);
  const output = describeMatches(html, matches);
  assert.match(output, /anchor=\(none\)/);
  assert.match(output, /note: no data-local-id on this node or its ancestors/);
});

test("scopes a text needle to the requested local-id", () => {
  const scoped = findElements(baseline, {
    localId: "panel-1",
    text: "rollout date",
  });
  assert.equal(scoped.matches.length, 1);
  assert.equal(
    baseline.slice(scoped.matches[0].start, scoped.matches[0].end),
    "<p>rollout date is set on the PRD.</p>",
  );
  const outside = findElements(baseline, {
    localId: "panel-4",
    text: "rollout date",
  });
  assert.equal(outside.matches.length, 0);
  assert.equal(outside.textMisses.length, 2);
});

test("lists anchors without the element body", async () => {
  const directory = await mkdtemp(join(tmpdir(), "extract-node-"));
  const file = join(directory, "baseline.html");
  await writeFile(file, baseline);
  try {
    const list = spawnSync(
      process.execPath,
      [script, file, "--local-id", "sec-2", "--list"],
      {
        encoding: "utf8",
      },
    );
    assert.equal(list.status, 0);
    assert.match(
      list.stdout.trim(),
      /^1\/1 section\[local-id=sec-2\] — chars \d+-\d+ — anchor=self$/,
    );
    assert.doesNotMatch(list.stdout, /<section/);

    const ambiguous = spawnSync(
      process.execPath,
      [script, file, "--text", "rollout date"],
      {
        encoding: "utf8",
      },
    );
    assert.equal(ambiguous.status, 2);
    assert.match(ambiguous.stdout, /Ambiguous: 2 elements match/);

    const missing = spawnSync(
      process.execPath,
      [script, file, "--local-id", "nope"],
      {
        encoding: "utf8",
      },
    );
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /No element matches local-id "nope"/);

    const missingWithText = spawnSync(
      process.execPath,
      [script, file, "--local-id", "nope", "--text", "rollout date"],
      {
        encoding: "utf8",
      },
    );
    assert.equal(missingWithText.status, 1);
    assert.match(missingWithText.stderr, /No element matches local-id "nope"/);
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});

test("matches a needle spanning inline markup and entities", () => {
  const html =
    "<div><p>R&amp;D notes</p>" +
    "<p>rollout <strong>date</strong> is set.</p></div>";
  const entities = findElements(html, { text: "R&D" });
  assert.equal(entities.matches.length, 1);
  assert.equal(
    html.slice(entities.matches[0].start, entities.matches[0].end),
    "<p>R&amp;D notes</p>",
  );

  const inline = findElements(html, { text: "rollout date" });
  assert.equal(inline.matches.length, 1);
  assert.equal(inline.matches[0].tag, "p");
});

test("matches a needle behind numeric and typographic entities", () => {
  const html =
    "<div><p>perch&eacute; il rollout cambia</p>" +
    "<p>window &#8212; ten days</p>" +
    "<p>window &#x2014; twenty days</p>" +
    "<p>&amp;unknown; entity stays</p></div>";

  const named = findElements(html, { text: "perché" });
  assert.equal(named.matches.length, 1);
  assert.equal(
    html.slice(named.matches[0].start, named.matches[0].end),
    "<p>perch&eacute; il rollout cambia</p>",
  );

  const decimal = findElements(html, { text: "window — ten days" });
  assert.equal(decimal.matches.length, 1);
  assert.match(
    html.slice(decimal.matches[0].start, decimal.matches[0].end),
    /&#8212;/,
  );

  const hexadecimal = findElements(html, { text: "window — twenty days" });
  assert.equal(hexadecimal.matches.length, 1);

  assert.equal(findElements(html, { text: "&unknown;" }).matches.length, 1);
});

test("exposes the anchor in machine-readable output", () => {
  const json = spawnSync(
    process.execPath,
    [script, "-", "--text", "Rollout window", "--json"],
    { encoding: "utf8", input: baseline },
  );
  assert.equal(json.status, 0);
  const [entry] = JSON.parse(json.stdout);
  assert.equal(entry.tag, "p");
  assert.equal(entry.localId, null);
  assert.equal(entry.anchor.tag, "section");
  assert.equal(entry.anchor.localId, "sec-2");
  assert.match(entry.html, /^<p>Rollout window/);
});

test("reads the page from stdin when the path is -", async () => {
  const stdin = spawnSync(
    process.execPath,
    [script, "-", "--local-id", "sec-2", "--list"],
    { encoding: "utf8", input: baseline },
  );
  assert.equal(stdin.status, 0);
  assert.match(
    stdin.stdout.trim(),
    /^1\/1 section\[local-id=sec-2\] — chars \d+-\d+ — anchor=self$/,
  );
});

test("unwraps the HTML body from a saved MCP tool-output envelope", () => {
  assert.equal(
    unwrapBody(JSON.stringify({ data: { body: { value: baseline } } })),
    baseline,
  );
  assert.equal(unwrapBody(`\uFEFF  {"value":"<p>one</p>"}`), "<p>one</p>");
  assert.equal(unwrapBody(baseline), baseline);
  assert.equal(unwrapBody('{"status":"draft"}'), '{"status":"draft"}');
});

test("selects a node inside a tool-output envelope", async () => {
  const dir = await mkdtemp(join(tmpdir(), "extract-node-"));
  try {
    const envelope = join(dir, "page.json");
    await writeFile(
      envelope,
      JSON.stringify({ data: { body: { value: baseline } } }),
    );
    const run = spawnSync(
      process.execPath,
      [script, envelope, "--local-id", "panel-1", "--list"],
      { encoding: "utf8" },
    );
    assert.equal(run.status, 0);
    assert.match(
      run.stdout.trim(),
      /^1\/1 div\[local-id=panel-1\] — chars \d+-\d+ — anchor=self$/,
    );
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});

test("runs when the script is reached through a symlinked path", async () => {
  const dir = await mkdtemp(join(tmpdir(), "extract-node-link-"));
  try {
    const linked = join(dir, "extract-node.js");
    await symlink(script, linked);
    const run = spawnSync(
      process.execPath,
      [linked, "-", "--local-id", "sec-2", "--list"],
      { encoding: "utf8", input: baseline },
    );
    assert.equal(run.status, 0);
    assert.match(run.stdout.trim(), /^1\/1 section\[local-id=sec-2\]/);
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
});

test("can be imported when process.argv[1] is not a real path", () => {
  const moduleUrl = new URL(
    "../../skills/confluence-librarian/scripts/extract-node.js",
    import.meta.url,
  ).href;
  const run = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `process.argv[1] = "/not/a/real/path"; await import(${JSON.stringify(moduleUrl)});`,
    ],
    { encoding: "utf8" },
  );

  assert.equal(run.status, 0, run.stderr);
});
