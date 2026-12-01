// Extracts one complete element from a persisted Confluence HTML baseline.
import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VOID_ELEMENTS = new Set(
  "area base br col embed hr img input link meta param source track wbr".split(
    " ",
  ),
);
const RAW_TEXT_ELEMENTS = new Set(["script", "style", "textarea", "title"]);
// Numeric references cover most of what Confluence emits, so this table only
// carries the names that survive a round trip: markup, whitespace, the
// typography that Word pastes leave behind, and accented Latin letters.
const NAMED_ENTITIES = new Map(
  Object.entries({
    aacute: "\u00e1",
    agrave: "\u00e0",
    Agrave: "\u00c0",
    amp: "&",
    apos: "'",
    bull: "\u2022",
    copy: "\u00a9",
    deg: "\u00b0",
    eacute: "\u00e9",
    Eacute: "\u00c9",
    egrave: "\u00e8",
    Egrave: "\u00c8",
    euro: "\u20ac",
    gt: ">",
    hellip: "\u2026",
    iacute: "\u00ed",
    igrave: "\u00ec",
    Igrave: "\u00cc",
    laquo: "\u00ab",
    ldquo: "\u201c",
    lsquo: "\u2018",
    lt: "<",
    mdash: "\u2014",
    middot: "\u00b7",
    nbsp: "\u00a0",
    ndash: "\u2013",
    oacute: "\u00f3",
    ograve: "\u00f2",
    Ograve: "\u00d2",
    plusmn: "\u00b1",
    quot: '"',
    raquo: "\u00bb",
    rdquo: "\u201d",
    reg: "\u00ae",
    rsquo: "\u2019",
    times: "\u00d7",
    trade: "\u2122",
    uacute: "\u00fa",
    ugrave: "\u00f9",
    Ugrave: "\u00d9",
  }),
);

export function ambiguityHint(elements, limit = 10) {
  const sorted = [...elements].sort((left, right) => left.start - right.start);
  const shown = sorted
    .slice(0, limit)
    .map(
      (element, index) =>
        `  ${index + 1}. ${describePath(element)} — chars ` +
        `${element.start}-${element.end} — ${describeAnchor(element)}`,
    );
  if (sorted.length > shown.length) {
    shown.push(`  … ${sorted.length - shown.length} more (use --list)`);
  }
  return (
    `Ambiguous: ${sorted.length} elements match. Re-run with the exact ` +
    `--local-id:\n${shown.join("\n")}`
  );
}

// `edits` can only address a node that carries a data-local-id, so a text hit
// nested in an anonymous paragraph reports the nearest addressable ancestor.
export function anchorOf(element) {
  for (let current = element; current; current = current.parent) {
    if (current.localId) {
      return current;
    }
  }
  return null;
}

export function describeMatches(html, elements, { list = false } = {}) {
  const sorted = [...elements].sort((left, right) => left.start - right.start);
  if (list) {
    return sorted
      .map(
        (element, index) =>
          `${index + 1}/${sorted.length} ${describePath(element)} — chars ` +
          `${element.start}-${element.end} — ${describeAnchor(element)}`,
      )
      .join("\n");
  }
  return sorted
    .map((element, index) => {
      const body = html.slice(element.start, element.end);
      const header =
        `match ${index + 1}/${sorted.length} — <${element.tag}> — ` +
        `chars ${element.start}-${element.end} (${body.length}) — ` +
        `data-local-id=${element.localId ?? "(none)"} — ` +
        describeAnchor(element);
      const lines = [header, `path: ${describePath(element)}`];
      if (!anchorOf(element)) {
        lines.push(
          "note: no data-local-id on this node or its ancestors — a " +
            "granular edit cannot address it; use a full body update.",
        );
      }
      lines.push(body);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function describePath(element) {
  const chain = [];
  for (let current = element; current; current = current.parent) {
    chain.unshift(describe(current));
  }
  return chain.length > 6
    ? ["…", ...chain.slice(-5)].join(" > ")
    : chain.join(" > ");
}

export function findElements(html, { localId, text } = {}) {
  const { elements, texts } = scanHtml(html);
  const scoped = localId
    ? elements.filter((element) => element.localId === localId)
    : null;
  if (scoped && scoped.length === 0) {
    return { matches: [], textMisses: [] };
  }
  if (!text) {
    return { matches: scoped ?? [], textMisses: [] };
  }

  const matches = [];
  const textMisses = [];
  for (const element of smallestTextHits(texts, text)) {
    if (scoped && !scoped.some((scope) => isWithin(element, scope))) {
      textMisses.push(element);
      continue;
    }
    matches.push(element);
  }
  return { matches, textMisses };
}

export function scanHtml(html) {
  const lower = html.toLowerCase();
  const elements = [];
  const texts = [];
  const open = [];
  let cursor = 0;
  let textStart = 0;

  while (cursor < html.length) {
    const tagStart = html.indexOf("<", cursor);
    if (tagStart === -1) {
      break;
    }

    const markup = readMarkup(html, lower, tagStart);
    if (markup.kind === "literal") {
      cursor = tagStart + 1;
      continue;
    }
    pushTextSegment(html, texts, textStart, tagStart, open.at(-1) ?? null);
    if (markup.kind === "special") {
      cursor = markup.end;
      textStart = cursor;
      continue;
    }

    if (markup.closeTag) {
      closeElement(
        open,
        markup.closeTag[1].toLowerCase(),
        tagStart,
        markup.end,
      );
      cursor = markup.end;
      textStart = markup.end;
      continue;
    }

    const tag = markup.openTag[1].toLowerCase();
    const attributes = parseAttributes(
      markup.tagText.slice(markup.openTag[0].length).replace(/\/?\s*>$/, ""),
    );
    const element = {
      end: null,
      localId: attributes.get("data-local-id"),
      parent: open.at(-1) ?? null,
      selfClosing: VOID_ELEMENTS.has(tag) || /\/\s*>$/.test(markup.tagText),
      start: tagStart,
      tag,
    };
    elements.push(element);

    if (element.selfClosing) {
      element.end = markup.end;
      cursor = markup.end;
      textStart = markup.end;
      continue;
    }

    if (RAW_TEXT_ELEMENTS.has(tag)) {
      const rawEnd = findRawTextEnd(lower, html, tag, markup.end);
      element.end = rawEnd;
      cursor = rawEnd;
      textStart = rawEnd;
      continue;
    }

    open.push(element);
    cursor = markup.end;
    textStart = markup.end;
  }

  if (textStart < html.length) {
    texts.push({
      end: html.length,
      parent: open.at(-1) ?? null,
      start: textStart,
      value: html.slice(textStart),
    });
  }
  for (const element of open) {
    element.end = html.length;
  }

  return { elements, texts };
}

function closeElement(open, name, tagStart, end) {
  for (let i = open.length - 1; i >= 0; i -= 1) {
    if (open[i].tag === name) {
      for (let j = open.length - 1; j > i; j -= 1) {
        open[j].end = tagStart;
      }
      open[i].end = end;
      open.length = i;
      return;
    }
  }
}

function countOccurrences(haystack, needle) {
  let count = 0;
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    count += 1;
    at = haystack.indexOf(needle, at + needle.length);
  }
  return count;
}

// Decoded text is what `--text` is matched against, so a needle typed as it
// reads on the page has to find `perch&eacute;` and `&#8212;` alike. A single
// pass keeps `&amp;lt;` at one level, and anything unknown stays untouched.
function decodeEntities(value) {
  return value.replace(
    /&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]*));/g,
    (entity, decimal, hexadecimal, name) => {
      if (name) {
        return NAMED_ENTITIES.get(name) ?? entity;
      }
      const codePoint = decimal
        ? Number(decimal)
        : Number.parseInt(hexadecimal, 16);
      const unrepresentable =
        codePoint === 0 ||
        codePoint > 0x10ffff ||
        (codePoint >= 0xd800 && codePoint <= 0xdfff);
      return unrepresentable ? entity : String.fromCodePoint(codePoint);
    },
  );
}

function describe(element) {
  return element.localId
    ? `${element.tag}[local-id=${element.localId}]`
    : element.tag;
}

function describeAnchor(element) {
  const anchor = anchorOf(element);
  if (!anchor) {
    return "anchor=(none)";
  }
  return anchor === element
    ? "anchor=self"
    : `anchor=${describe(anchor)} chars ${anchor.start}-${anchor.end}`;
}

function findRawTextEnd(lower, html, tag, end) {
  const closingPattern = new RegExp(`</${tag}(?=[\\s/>])`, "g");
  closingPattern.lastIndex = end;
  const closing = closingPattern.exec(lower)?.index ?? -1;
  return closing === -1 ? html.length : tagEnd(html, closing);
}

function isWithin(element, ancestor) {
  for (let current = element; current; current = current.parent) {
    if (current === ancestor) {
      return true;
    }
  }
  return false;
}

function parseAttributes(source) {
  const attributes = new Map();
  const pattern =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]*)))?/g;
  for (const match of source.matchAll(pattern)) {
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attributes.set(match[1].toLowerCase(), decodeEntities(value));
  }
  return attributes;
}

function pushTextSegment(html, texts, textStart, end, parent) {
  if (end > textStart) {
    texts.push({
      end,
      parent,
      start: textStart,
      value: html.slice(textStart, end),
    });
  }
}

function readMarkup(html, lower, tagStart) {
  if (lower.startsWith("<!--", tagStart)) {
    const end = html.indexOf("-->", tagStart);
    return { end: end === -1 ? html.length : end + 3, kind: "special" };
  }
  if (lower.startsWith("<![cdata[", tagStart)) {
    const end = lower.indexOf("]]>", tagStart);
    return { end: end === -1 ? html.length : end + 3, kind: "special" };
  }
  if (lower.startsWith("<!", tagStart) || lower.startsWith("<?", tagStart)) {
    const end = html.indexOf(">", tagStart);
    return { end: end === -1 ? html.length : end + 1, kind: "special" };
  }

  // A `<` only begins markup when a letter (or `/` and a letter) follows it.
  // Otherwise text such as `a < b` or `<b, it's ok` would make tagEnd scan past
  // a stray quote to the end of the document.
  if (!/^<\/?[a-zA-Z]/.test(html.slice(tagStart, tagStart + 3))) {
    return { kind: "literal" };
  }

  const end = tagEnd(html, tagStart);
  if (html[end - 1] !== ">") {
    return { kind: "literal" };
  }

  const tagText = html.slice(tagStart, end);
  const closeTag = /^<\/([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tagText);
  const openTag = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tagText);
  if (!closeTag && !openTag) {
    return { kind: "literal" };
  }
  return { closeTag, end, kind: "element", openTag, tagText };
}

// Visible text runs across inline markup and entities, so a needle is matched
// against each element's decoded descendant text, then narrowed to the
// smallest hit: "rollout date" in `<p>rollout <strong>date</strong></p>`
// selects the paragraph. An ancestor is dropped only when descendants account
// for all of its occurrences, because it may hold a separate one of its own:
// `<p>rollout date; previous <strong>rollout date</strong></p>` keeps both.
function smallestTextHits(texts, needle) {
  const byElement = new Map();
  for (const segment of texts) {
    const decoded = decodeEntities(segment.value);
    for (let node = segment.parent; node; node = node.parent) {
      byElement.set(node, (byElement.get(node) ?? "") + decoded);
    }
  }
  const counts = new Map();
  for (const [element, value] of byElement) {
    const count = countOccurrences(value, needle);
    if (count > 0) {
      counts.set(element, count);
    }
  }
  const covered = new Map();
  for (const [element, count] of counts) {
    for (let node = element.parent; node; node = node.parent) {
      if (counts.has(node)) {
        covered.set(node, (covered.get(node) ?? 0) + count);
        break;
      }
    }
  }
  return [...counts.keys()].filter(
    (element) => counts.get(element) > (covered.get(element) ?? 0),
  );
}

function tagEnd(html, start) {
  let quote = null;
  for (let i = start + 1; i < html.length; i += 1) {
    const character = html[i];
    if (quote) {
      if (character === quote) {
        quote = null;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
    } else if (character === ">") {
      return i + 1;
    }
  }
  return html.length;
}

const BODY_EXTRACTORS = [
  (parsed) => parsed?.data?.body?.value,
  (parsed) => parsed?.data?.value,
  (parsed) => parsed?.body?.value,
  (parsed) => parsed?.value,
];

/**
 * Accepts raw HTML or a saved MCP tool-output envelope and returns the HTML body.
 * An envelope holds the page under `data.body.value`; anything else passes through.
 */
export function unwrapBody(source) {
  const candidate = source.replace(/^\uFEFF/, "").trimStart();
  if (!candidate.startsWith("{")) {
    return source;
  }
  let parsed;
  try {
    parsed = JSON.parse(candidate);
  } catch {
    return source;
  }
  for (const pick of BODY_EXTRACTORS) {
    const value = pick(parsed);
    if (typeof value === "string" && value.includes("<")) {
      return value;
    }
  }
  return source;
}

async function main() {
  const { file, options } = parseArgs(process.argv.slice(2));
  const source =
    file === "-" ? await readStdin() : await readFile(resolve(file), "utf8");
  const html = unwrapBody(source);
  const { matches, textMisses } = findElements(html, options);

  if (matches.length === 0) {
    // A missing --local-id is the real cause even when --text is also given,
    // so report the local-id instead of a text miss the user cannot action.
    const missingLocalId =
      options.localId !== undefined &&
      !scanHtml(html).elements.some(
        (element) => element.localId === options.localId,
      );
    const tried =
      missingLocalId || options.text === undefined
        ? `local-id ${JSON.stringify(options.localId)}`
        : `text ${JSON.stringify(options.text)}`;
    const hint = textMisses.length
      ? " The text matched outside the requested local-id only."
      : "";
    console.error(`No element matches ${tried}.${hint}`);
    process.exitCode = 1;
    return;
  }

  if (options.json) {
    console.log(
      JSON.stringify(
        matches.map((element) => {
          const anchor = anchorOf(element);
          return {
            anchor: anchor
              ? {
                  end: anchor.end,
                  localId: anchor.localId,
                  start: anchor.start,
                  tag: anchor.tag,
                }
              : null,
            end: element.end,
            html: options.list
              ? undefined
              : html.slice(element.start, element.end),
            localId: element.localId ?? null,
            path: describePath(element),
            start: element.start,
            tag: element.tag,
          };
        }),
        null,
        2,
      ),
    );
  } else if (options.list) {
    console.log(describeMatches(html, matches, { list: true }));
  } else if (matches.length > 1 && !options.all) {
    console.log(ambiguityHint(matches));
  } else {
    console.log(describeMatches(html, matches));
  }

  if (matches.length > 1 && !options.list && !options.json && !options.all) {
    process.exitCode = 2;
  }
}

function parseArgs(argv) {
  const options = { all: false, json: false, list: false };
  const positional = [];
  for (let i = 0; i < argv.length; i += 1) {
    const argument = argv[i];
    if (argument === "--local-id" || argument === "--text") {
      const value = argv[i + 1];
      if (value === undefined) {
        throw new Error(`${argument} needs a value.`);
      }
      options[argument === "--local-id" ? "localId" : "text"] = value;
      i += 1;
    } else if (argument === "--list") {
      options.list = true;
    } else if (argument === "--json") {
      options.json = true;
    } else if (argument === "--all") {
      options.all = true;
    } else if (argument.startsWith("-") && argument !== "-") {
      throw new Error(`Unknown option ${argument}.`);
    } else {
      positional.push(argument);
    }
  }
  if (positional.length !== 1) {
    throw new Error(
      "Usage: node extract-node.js <baseline.html|-> " +
        "(--local-id <id> | --text <needle>) [--list] [--json] [--all]. " +
        "The file may be raw HTML or a saved MCP tool-output envelope.",
    );
  }
  if (!options.localId && !options.text) {
    throw new Error("Pass --local-id or --text to select an element.");
  }
  return { file: positional[0], options };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Compare real paths: a skill is often reached through a symlinked directory
// (a staged plugin copy, /tmp on macOS), and a mismatch skips main() silently.
const entryPoint = realpathSync(fileURLToPath(import.meta.url));
function isInvokedAsScript() {
  try {
    return (
      process.argv[1] !== undefined &&
      realpathSync(process.argv[1]) === entryPoint
    );
  } catch {
    return false;
  }
}

if (isInvokedAsScript()) {
  try {
    await main();
  } catch (error) {
    console.error(`Extraction failed: ${error.message}`);
    process.exitCode = 1;
  }
}
