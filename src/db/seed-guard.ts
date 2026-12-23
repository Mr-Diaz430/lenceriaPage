/**
 * Production guard for the development seed.
 *
 * `npm run db:seed` resets the catalog tables and inserts placeholder products.
 * Against the owner's production database that destroys the real catalog and
 * photos with no undo, so the seed refuses to start whenever the database looks
 * like production. There is deliberately no `--force`: seeding is never a valid
 * production operation, and the real catalog is loaded through the owner admin
 * panel.
 */
import { databaseUrl } from "./index.ts";

/**
 * Hosts that mean a local development database. Anything else — Neon, a remote
 * host or an unparseable URL — is treated as production.
 */
const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "db"]);

/**
 * Only the environment flags that can mark a deployment are read here. Both
 * are optional: a real environment usually has neither, one or the other.
 */
export type SeedGuardEnv = Partial<Pick<NodeJS.ProcessEnv, "NODE_ENV" | "VERCEL">>;

function databaseHost(url: string): string | null {
  try {
    // `new URL` keeps the brackets around an IPv6 literal; strip them so the
    // host compares as `::1`.
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return host || null;
  } catch {
    return null;
  }
}

/**
 * Returns the production reason that blocks the seed, or `null` when seeding a
 * local development database is allowed. `resolveUrl` is only called once the
 * cheap environment checks pass, so a Vercel deploy without `DATABASE_URL`
 * still refuses with the production reason instead of a connection error.
 */
export function seedRefusalReason(
  env: SeedGuardEnv = process.env,
  resolveUrl: () => string = databaseUrl,
): string | null {
  if (env.NODE_ENV === "production") return 'NODE_ENV is "production"';
  if (env.VERCEL) return "VERCEL is set";

  const host = databaseHost(resolveUrl());
  if (!host) return "the database URL does not point at a local development host";
  if (!LOCAL_DATABASE_HOSTS.has(host)) {
    return `the database host "${host}" is not a local development host`;
  }

  return null;
}

/** The exact message the seed prints before it exits non-zero. */
export function seedRefusalMessage(reason: string): string {
  return [
    `Refusing to seed: ${reason}.`,
    "Seeding resets the catalog tables and inserts placeholder products, which would destroy the real catalog and photos with no undo.",
    "The real catalog is loaded through the owner admin panel, never by seeding.",
  ].join(" ");
}

export class ProductionSeedRefusedError extends Error {
  constructor(reason: string) {
    super(seedRefusalMessage(reason));
    this.name = "ProductionSeedRefusedError";
  }
}

/** Throws `ProductionSeedRefusedError` when the seed must not run. */
export function assertSeedAllowed(): void {
  const reason = seedRefusalReason();
  if (reason) throw new ProductionSeedRefusedError(reason);
}
