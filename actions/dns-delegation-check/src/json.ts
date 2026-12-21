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

const hasUnsafeObjectKey = (value: unknown): boolean => {
  if (Array.isArray(value)) {
    return value.some(hasUnsafeObjectKey);
  }
  if (value === null || typeof value !== "object") {
    return false;
  }
  return Object.entries(value).some(
    ([key, nestedValue]) =>
      key === "__proto__" || hasUnsafeObjectKey(nestedValue),
  );
};

export const parseJsonInput = (raw: string, inputName: string): unknown => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${inputName}`, { cause: error });
  }
  if (hasUnsafeObjectKey(parsed)) {
    throw new Error(`Unsafe object key '__proto__' in ${inputName}`);
  }
  return parsed;
};
