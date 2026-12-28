---
description: This file describes the TypeScript code style for the project.
applyTo: "**/*.ts, **/*.js, **/package.json"
---

# Copilot Guidelines for TypeScript Code

## General Rules

- Use kebab-case for file and folder names.
- Use named exports; avoid default exports.
- Keep modules free of side effects: export values and functions without executing code at import time.
- Do not access `process.env` outside an entrypoint; pass configuration through parameters.
- Use `@pagopa/oxlint-config` for consistent linting rules; run them through the `lint` Nx target instead of invoking oxlint directly.
- The `lint` target only covers files an Nx project owns and lints. Root configs (`.pnpmfile.cjs`, `oxfmt.config.ts`), the JavaScript inside a Terraform module such as `infra/modules/aws_open_next`, and `plugins/padef/skills` fall outside it: run `pnpm exec oxlint .` at the workspace root to check them.
- Keep modules and functions small and single-responsibility. Methods should fit within a single screen.
- Adhere to Ports and Adapters Architecture by isolating implementation details within adapters and maintaining strict layering to prevent leaking implementation concerns.
- Do not create global utility or types packages; keep helpers and types close to where they are used.
- **Extract a local strategy seam on the second or third variant**: When adding a second or third variant of a behavior (such as auth flows, manifest loaders, build/push modes, or publisher adapters), or editing a function that branches on the same mode flag across multiple blocks, replace the conditional chain with a typed strategy map or adapter seam local to the package and express each variant through an explicit discriminant.
- Avoid barrel files; import directly from source files.
- Use lint tasks to automate code styling and ordering; avoid manual fixes for imports or methods ordering.
- Avoid dynamic imports (`import()`) unless absolutely necessary for conditional loading, JSON/module metadata imports, or intentionally deferring module loading/side effects.
- Add a short file header that states the module purpose and how it fits into the overall architecture.
- Prefer `const`, immutable structures, and pure functions over `let`/`var` mutations.
- Favor functional programming patterns for control flow over imperative statements. Anyway, don't force functional programming or other paradigms in areas where they add complexity: suitable for frontend or SDK layers, but not mandatory everywhere.
- Use `async/await` for asynchronous code for clarity.
- Document non-obvious decisions and the rationale (the "why") in comments.
- Use clear and descriptive names for all identifiers, avoiding abbreviations that obscure intent.

### Data Validation and Type Safety

**Always validate external inputs with zod:** API responses, environment variables, user input, database results, file contents.

**Zod rules:**

- New code: zod v4; existing code: keep current version until migrated
- Use `.safeParse()` and handle both success/failure paths
- Export schemas alongside inferred types
- Check `error instanceof z.ZodError` (instead of duck-typing `"issues" in error`) and include concise `issue.path` and `issue.message` details when formatting validation failures
- Treat empty string overrides as unset (`!value`, not `value === undefined`) when an empty environment variable or token means "not provided"
- Require expected fields in external CLI JSON schemas (avoid `.optional().default("")` on mandatory fields) and select the first populated array when normalizing alternate casings instead of `??`, which lets `[]` shadow a non-empty fallback
- Match the full upstream grammar when validating external identifiers (such as hostnames, Docker repository names, or DNS labels): reject URL schemes and trailing slashes, accept valid punctuation defined by the format (for example `--` and `__` in Docker names), normalize consistently, and reject duplicates after normalization

**Avoid casts for:** JSON parsing → zod, enum conversion → zod refinements, bypassing type errors → fix root cause

```ts
// ❌ Bad
const user = JSON.parse(data) as User;

// ✅ Good
const userSchema = z.object({ name: z.string(), email: z.string().email() });
const result = userSchema.safeParse(JSON.parse(data));
if (!result.success) {
  /* handle validation error */
}
```

### Error Handling

**Never silently ignore errors.** Only catch exceptions you can meaningfully handle. Propagate others and preserve the original error with `cause`.

```ts
// ❌ Bad: Silent failure
try {
  await fetchUser(id);
} catch {}

// ❌ Bad: Lost information
try {
  await fetchUser(id);
} catch (err) {
  throw new Error("Failed");
}

// ✅ Good: Only catch when you handle it
try {
  await cache.delete(key);
} catch (e) {
  console.warn("Cache cleanup failed", e);
}

// ✅ Good: Preserve original error
try {
  await fetchUser(id);
} catch (err) {
  throw new Error(`Failed to fetch user ${id}`, { cause: err });
}
```

- Avoid deeply nested control flow; prefer early returns or small helper functions.
- In batch checks over multiple items, collect per-item failures so one error does not hide the rest, and emit an explicit error message when zero items were checked.
- Use asynchronous functions for I/O-bound operations. Never use `writeFileSync` or similar blocking calls.
- Favor dependency injection over instantiating collaborators with `new` inside methods.
- Use ES Modules (`import`/`export`) and include `.js`/`.ts` extensions in new code.

## NodeJS

When coding for NodeJS environments:

- Always prefer NodeJS built-in modules over implementing custom logic (e.g., use `assert` module instead of writing custom assertion functions)
- Code for NodeJS must be compatible with the version specified in the root `.node-version` file

## Dependencies and Publishing

- Use catalog versions from [pnpm-workspace.yaml](../../pnpm-workspace.yaml) for common packages.
- Add dependencies: `pnpm --filter <workspace-name> add <package-name>`.
- Add root-level dependencies: `pnpm add -w <package-name>`.
- **Align registries for published `@pagopa/*` packages**: Check the package's actual `publishConfig` rather than assuming its registry: a package publishes to GitHub Packages when `publishConfig["@pagopa:registry"] = "https://npm.pkg.github.com/"` (e.g. `@pagopa/nx-*`, `@pagopa/oxlint-config`, `@pagopa/dx-tasks`), and to npmjs either with an explicit `publishConfig.registry = "https://registry.npmjs.org/"` (e.g. `@pagopa/opex-dashboard`) or with no registry configuration at all (e.g. `@pagopa/azure-tracing`, `@pagopa/dx-cli`). Before adding a runtime `workspace:^` dependency to a GitHub-Packages package, verify that the dependency also publishes to GitHub Packages: `workspace:^` succeeds locally, but external consumers mapping `@pagopa:registry` to GitHub Packages fail to install npmjs-only dependencies.
- **Weigh consumer footprint and reuse sibling libraries**: Before adding heavy runtime dependencies to a multi-purpose published package (such as `@pagopa/nx-dx`), verify that every consumer should pay that install cost (otherwise isolate the entry point or make the dependency optional), and reuse libraries already used by sibling packages rather than adding duplicate parsers or helpers.
- **Treat registry changes as breaking**: Moving a published package between npmjs and GitHub Packages breaks existing consumer installations and requires a `major` version plan with migration steps unless explicitly scoped otherwise.
- **Preserve CLI flags in custom `nx-release-publish` targets**: Invoke nested Nx targets with `pnpm nx` (never `npx nx`) and keep `forwardAllArgs: true` (or explicit flag forwarding) on `nx:run-commands` publish targets so `--dry-run`, `--tag`, `--otp`, and `--first-release` reach every publish command.
