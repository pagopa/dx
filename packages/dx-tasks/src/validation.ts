/** Provides dependency-free runtime validation primitives for dx-tasks. */

export type SafeParseResult<T> =
  | { data: T; success: true }
  | { error: Error; success: false };

export interface Schema<T> {
  parse: (input: unknown) => T;
  safeParse: (input: unknown) => SafeParseResult<T>;
}

export class ValidationError extends TypeError {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export const createSchema = <T>(parse: (input: unknown) => T): Schema<T> => ({
  parse,
  safeParse: (input) => {
    try {
      return { data: parse(input), success: true };
    } catch (error) {
      if (!(error instanceof ValidationError)) {
        throw error;
      }

      return {
        error,
        success: false,
      };
    }
  },
});

export const parseRecord = (
  input: unknown,
  path = "value",
): Record<string, unknown> => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ValidationError(`Expected ${path} to be an object`);
  }

  return input as Record<string, unknown>;
};

export const parseString = (
  input: unknown,
  path: string,
  { nonEmpty = false }: { nonEmpty?: boolean } = {},
): string => {
  if (typeof input !== "string" || (nonEmpty && input.length === 0)) {
    throw new ValidationError(
      `Expected ${path} to be ${nonEmpty ? "a non-empty string" : "a string"}`,
    );
  }

  return input;
};

export const parseBoolean = (input: unknown, path: string): boolean => {
  if (typeof input !== "boolean") {
    throw new ValidationError(`Expected ${path} to be a boolean`);
  }

  return input;
};

export const parsePositiveInteger = (input: unknown, path: string): number => {
  if (typeof input !== "number" || !Number.isInteger(input) || input <= 0) {
    throw new ValidationError(`Expected ${path} to be a positive integer`);
  }

  return input;
};

export const parseArray = <T>(
  input: unknown,
  path: string,
  parseItem: (item: unknown, itemPath: string) => T,
): T[] => {
  if (!Array.isArray(input)) {
    throw new ValidationError(`Expected ${path} to be an array`);
  }

  return input.map((item, index) => parseItem(item, `${path}[${index}]`));
};

export const parseStringArray = (input: unknown, path: string): string[] =>
  parseArray(input, path, parseString);

export const parseOptionalString = (
  input: unknown,
  path: string,
  options?: { nonEmpty?: boolean },
): string | undefined =>
  input === undefined ? undefined : parseString(input, path, options);

export const parseEnum = <T extends string>(
  input: unknown,
  path: string,
  values: readonly T[],
): T => {
  const parsedValue =
    typeof input === "string"
      ? values.find((value) => value === input)
      : undefined;

  if (parsedValue === undefined) {
    throw new ValidationError(
      `Expected ${path} to be one of: ${values.join(", ")}`,
    );
  }

  return parsedValue;
};
