/**
 * Migration guard for `npm run db:migrate`.
 *
 * The app, `drizzle-kit` and the seed now load the same `.env*` files, so a plain
 * `npm run db:migrate` resolves whatever connection string those files name. On a
 * developer machine that is usually the local Docker Postgres, but the same
 * untracked file may hold a remote Neon URL — and then a file alone would move the
 * migration to a database nobody named on the command line. This guard refuses
 * that: a URL resolved only from a file must be a local development host. A remote
 * target has to be named explicitly in the environment the command was invoked
 * with, exactly as the README documents:
 *
 *   DATABASE_URL="<direct connection string>" npm run db:migrate
 *
 * There is deliberately no override flag. The guard decides from the resolved URL
 * alone (the host is read from it, never dialled), so it never opens a connection.
 */
import { pathToFileURL } from "node:url";
// First import: it captures `DATABASE_URL` before reading the `.env*` files, so
// `invokedDatabaseUrl` is the invoking environment's value, never a file's.
import { invokedDatabaseUrl } from "./load-env.ts";
import { databaseUrl } from "./index.ts";
// `effectiveDatabaseHosts` is the one effective-host definition, shared with the
// seed guard so the two cannot drift apart.
import { LOCAL_DATABASE_HOSTS, effectiveDatabaseHosts } from "./seed-guard.ts";

/**
 * Returns the reason a migration must not run, or `null` when it may.
 *
 * `invokedDatabaseUrl` is the value `DATABASE_URL` had in the environment the
 * command was invoked with — before any `.env*` file was loaded. A remote database
 * is allowed only when that value is present; a file-inherited URL is allowed only
 * when every effective host it resolves to is a local development host.
 */
export function migrationRefusalReason(
  invokedDatabaseUrl: string | undefined,
  resolveUrl: () => string = databaseUrl,
): string | null {
  const hosts = effectiveDatabaseHosts(resolveUrl());
  const allLocal =
    hosts !== null && hosts.length > 0 && hosts.every((host) => LOCAL_DATABASE_HOSTS.has(host));
  if (allLocal) return null;
  if (invokedDatabaseUrl) return null;

  const offending = hosts?.find((host) => host !== "" && !LOCAL_DATABASE_HOSTS.has(host));
  return offending
    ? `the resolved database host "${offending}" is not a local development host`
    : "the resolved database URL does not point at a local development host";
}

/** The exact message the guard prints before it exits non-zero. */
export function migrationRefusalMessage(reason: string): string {
  return [
    `Refusing to migrate: ${reason}.`,
    "The connection string was resolved from an environment file, not from the environment this command was invoked with, so this command could have migrated a remote database the operator never named.",
    'To migrate a remote database on purpose, name the direct connection string on the command line: DATABASE_URL="<direct connection string>" npm run db:migrate',
  ].join(" ");
}

/** Runs the preflight and returns the process exit code: 0 allowed, 1 refused. */
export function runMigrationGuard(resolveUrl: () => string = databaseUrl): number {
  const reason = migrationRefusalReason(invokedDatabaseUrl, resolveUrl);
  if (reason === null) return 0;
  console.error(migrationRefusalMessage(reason));
  return 1;
}

// Only guard when this file is the entry point; the tests import it for the pure
// functions and must not trigger the preflight.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runMigrationGuard();
}
