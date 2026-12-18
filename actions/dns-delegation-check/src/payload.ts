/**
 * @fileoverview Parses and validates parent and child delegation payloads from
 * action inputs.
 */

import { parseJsonInput } from "./json.js";
import {
  type ChildPayload,
  ChildPayloadSchema,
  type ParentPayload,
  ParentPayloadSchema,
} from "./schema.js";

export const parseParentPayload = (raw: string): ParentPayload => {
  const parsed = ParentPayloadSchema.safeParse(
    parseJsonInput(raw, "parent-data"),
  );
  if (!parsed.success) {
    throw new Error("invalid parent delegation payload", {
      cause: parsed.error,
    });
  }
  return parsed.data;
};

export const parseChildPayloads = (raw: string): ChildPayload[] => {
  const parsedJson = parseJsonInput(raw, "children-data");
  if (!Array.isArray(parsedJson)) {
    throw new Error("children-data must be a JSON array");
  }
  const candidates: unknown[] = parsedJson;
  return candidates.map((candidate) => {
    const parsed = ChildPayloadSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new Error("invalid child delegation payload", {
        cause: parsed.error,
      });
    }
    return parsed.data;
  });
};
