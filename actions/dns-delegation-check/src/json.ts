/**
 * @fileoverview JSON input parsing and deterministic output serialization for
 * action payloads.
 */

const sortJsonKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sortJsonKeys);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, nestedValue]) => [key, sortJsonKeys(nestedValue)]),
    );
  }
  return value;
};

export const toCompactJson = (value: unknown): string =>
  JSON.stringify(sortJsonKeys(value));

export const parseJsonInput = (raw: string, inputName: string): unknown => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed;
  } catch (error) {
    throw new Error(`Invalid JSON in ${inputName}`, { cause: error });
  }
};
