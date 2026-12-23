/**
 * `.env*` loader for the non-Next entry points only: `drizzle-kit` (through
 * `drizzle.config.ts`), `node src/db/seed.ts` and `node src/db/migration-guard.ts`.
 *
 * Next.js runs its own loader in its own process, so the `@/db` module must never
 * load an env file: a second loader on that path changes what Vitest and every
 * other `@/db` consumer resolves, and could silently point them at another
 * database. Only this module, imported before anything else by the three CLI
 * entry points, reads the files.
 *
 * The value `DATABASE_URL` had in the invoking environment is captured before the
 * loader runs, so the guards can still tell a URL the operator named on the
 * command line from one that came only from a file.
 */
import * as nextEnvModule from "@next/env";

/**
 * The `DATABASE_URL` the invoking environment supplied, captured before any
 * `.env*` file is loaded. `undefined` when the variable was absent or blank.
 */
export const invokedDatabaseUrl = process.env.DATABASE_URL?.trim() || undefined;

type NextEnvModule = typeof import("@next/env");

/**
 * `@next/env` is CommonJS. Node's native ESM exposes its exports under `default`
 * (the named exports are not detected), while the CommonJS output `drizzle-kit`
 * compiles this file into exposes them directly. Preferring `default` when it is
 * present makes one call work from `node` and from `drizzle-kit` alike.
 */
const nextEnv: NextEnvModule =
  (nextEnvModule as NextEnvModule & { default?: NextEnvModule }).default ?? nextEnvModule;

// Load the same `.env*` files Next.js loads, so the app, `drizzle-kit` and the
// seed all resolve one `DATABASE_URL`. A file variable never overrides one
// already set, so a platform-provided URL still wins.
nextEnv.loadEnvConfig(process.cwd());
