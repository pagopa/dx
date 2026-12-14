// Stores PADEF initiative snapshots imported by the agent, with revision checks and save locking.
import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  open,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname } from "node:path";

import { RequestError } from "./request-error.mjs";

export const documentKinds = ["prd", "dr", "useCase", "backlogItem"];
const allowedParents = {
  prd: [],
  dr: ["prd"],
  useCase: ["dr"],
  backlogItem: ["dr", "useCase", "backlogItem"],
};
const idPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const refPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function createInitiativeState(statePath) {
  async function read() {
    let content;
    try {
      content = await readFile(statePath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return {
        path: statePath,
        revision: null,
        state: { initiatives: [], schemaVersion: 1 },
      };
    }
    let state;
    try {
      state = JSON.parse(content);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      throw new RequestError(
        422,
        `Invalid JSON in ${statePath}. Fix the file before importing initiatives.`,
      );
    }
    validateInitiativeState(state);
    return { path: statePath, revision: digest(content), state };
  }

  async function saveInitiative(input, now = new Date()) {
    if (
      !input ||
      !(
        input.revision === null ||
        (typeof input.revision === "string" &&
          /^[0-9a-f]{64}$/.test(input.revision))
      )
    ) {
      throw new RequestError(
        400,
        "A complete initiative revision is required. Read the current initiatives and retry.",
      );
    }
    const initiative = { ...input.initiative, importedAt: now.toISOString() };
    validateInitiative(initiative);
    await mkdir(dirname(statePath), { recursive: true });
    const lockPath = `${statePath}.lock`;
    let lock;
    try {
      lock = await open(lockPath, "wx");
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      throw new RequestError(
        409,
        `Initiatives are being saved. Retry later. If a process crashed, remove the stale lock at ${lockPath} only after checking no save is running.`,
      );
    }
    try {
      const current = await read();
      if (current.revision !== input.revision) {
        throw new RequestError(
          409,
          "Initiatives changed since they were read. Read them again, reconcile, and retry with the exact revision.",
        );
      }
      const others = current.state.initiatives.filter(
        (item) => item.id !== initiative.id,
      );
      const index = current.state.initiatives.findIndex(
        (item) => item.id === initiative.id,
      );
      const initiatives =
        index === -1
          ? [...others, initiative]
          : current.state.initiatives.map((item) =>
              item.id === initiative.id ? initiative : item,
            );
      const state = { ...current.state, initiatives };
      validateInitiativeState(state);
      const content = `${JSON.stringify(state, null, 2)}\n`;
      const temporaryPath = `${statePath}.${randomUUID()}.tmp`;
      await writeFile(temporaryPath, content, { flag: "wx" });
      try {
        await rename(temporaryPath, statePath);
      } catch (error) {
        await unlink(temporaryPath).catch(() => {});
        throw error;
      }
      return { path: statePath, revision: digest(content), state };
    } finally {
      await lock.close();
      await unlink(lockPath);
    }
  }

  return { read, saveInitiative };
}

export function validateInitiativeState(state) {
  if (
    !state ||
    typeof state !== "object" ||
    Array.isArray(state) ||
    state.schemaVersion !== 1 ||
    !Array.isArray(state.initiatives) ||
    state.initiatives.length > 100
  ) {
    throw new RequestError(
      422,
      "Invalid initiative state: expected schemaVersion 1 and at most 100 initiatives.",
    );
  }
  const ids = new Set();
  for (const initiative of state.initiatives) {
    validateInitiative(initiative);
    if (ids.has(initiative.id)) {
      throw new RequestError(
        422,
        `Duplicate initiative ID "${initiative.id}".`,
      );
    }
    ids.add(initiative.id);
  }
}

export function validateInitiative(initiative) {
  const fail = (message) => {
    throw new RequestError(422, `Invalid initiative: ${message}`);
  };
  if (
    !initiative ||
    typeof initiative !== "object" ||
    Array.isArray(initiative)
  )
    fail("expected an object.");
  if (typeof initiative.id !== "string" || !idPattern.test(initiative.id))
    fail("id must be a lowercase slug of at most 64 characters.");
  if (!validText(initiative.title, 200))
    fail("title must be 1-200 characters.");
  if (
    Object.hasOwn(initiative, "summary") &&
    !validText(initiative.summary, 2000)
  )
    fail("summary must be 1-2,000 characters.");
  if (
    typeof initiative.importedAt !== "string" ||
    Number.isNaN(Date.parse(initiative.importedAt))
  )
    fail("importedAt must be a timestamp.");
  if (
    !Array.isArray(initiative.sources) ||
    initiative.sources.length < 1 ||
    initiative.sources.length > 20 ||
    initiative.sources.some(
      (source) =>
        !source ||
        typeof source !== "object" ||
        !validText(source.label, 200) ||
        !validLocation(source.location),
    )
  )
    fail(
      "sources need 1-20 entries with a label and an https URL or repository-relative path.",
    );
  if (!Array.isArray(initiative.documents) || initiative.documents.length > 500)
    fail("documents must be an array of at most 500 entries.");
  const documents = new Map();
  for (const document of initiative.documents) {
    if (!document || typeof document !== "object" || Array.isArray(document))
      fail("each document must be an object.");
    if (typeof document.ref !== "string" || !refPattern.test(document.ref))
      fail("document ref must be a stable ID such as PRD-1, UC-01 or ABC-123.");
    if (documents.has(document.ref))
      fail(`duplicate document ref "${document.ref}".`);
    if (!documentKinds.includes(document.kind))
      fail(`document ${document.ref} has an unsupported kind.`);
    if (!validText(document.title, 200))
      fail(`document ${document.ref} needs a title of 1-200 characters.`);
    if (!validText(document.status, 40))
      fail(`document ${document.ref} needs a status of 1-40 characters.`);
    if (
      Object.hasOwn(document, "location") &&
      !validLocation(document.location)
    )
      fail(
        `document ${document.ref} location must be an https URL or repository-relative path.`,
      );
    if (
      Object.hasOwn(document, "openQuestions") &&
      !(
        Number.isInteger(document.openQuestions) &&
        document.openQuestions >= 0 &&
        document.openQuestions <= 1000
      )
    )
      fail(`document ${document.ref} openQuestions must be 0-1,000.`);
    if (
      Object.hasOwn(document, "gaps") &&
      !(
        Array.isArray(document.gaps) &&
        document.gaps.length <= 50 &&
        document.gaps.every((gap) => validText(gap, 500))
      )
    )
      fail(
        `document ${document.ref} gaps need at most 50 entries of 1-500 characters.`,
      );
    if (Object.hasOwn(document, "brownfieldUseCaseIds")) {
      if (
        document.kind !== "useCase" ||
        !Array.isArray(document.brownfieldUseCaseIds) ||
        document.brownfieldUseCaseIds.length > 50 ||
        new Set(document.brownfieldUseCaseIds).size !==
          document.brownfieldUseCaseIds.length ||
        !document.brownfieldUseCaseIds.every((id) => validText(id, 128))
      )
        fail(
          `document ${document.ref} can link brownfield use cases only from a use case, with up to 50 unique IDs.`,
        );
    }
    documents.set(document.ref, document);
  }
  for (const document of documents.values()) {
    if (!Object.hasOwn(document, "parentRef")) continue;
    const parent = documents.get(document.parentRef);
    if (!parent || parent === document)
      fail(`document ${document.ref} has an unknown parentRef.`);
    if (!allowedParents[document.kind].includes(parent.kind))
      fail(`a ${document.kind} cannot be a child of a ${parent.kind}.`);
  }
  for (const document of documents.values()) {
    const seen = new Set();
    for (
      let current = document;
      current && Object.hasOwn(current, "parentRef");
      current = documents.get(current.parentRef)
    ) {
      if (seen.has(current.ref))
        fail(`document ${document.ref} has a cyclic parent chain.`);
      seen.add(current.ref);
    }
  }
}

function validText(value, max) {
  return (
    typeof value === "string" && value.trim() !== "" && value.length <= max
  );
}

export function validLocation(value) {
  if (!validText(value, 500) || /\s/.test(value)) return false;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  return (
    !value.startsWith("/") &&
    !value.startsWith("~") &&
    !value.includes("\\") &&
    !value.split("/").includes("..")
  );
}

function digest(content) {
  return createHash("sha256").update(content).digest("hex");
}
