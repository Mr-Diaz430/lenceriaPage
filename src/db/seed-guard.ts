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
 * host, a malformed authority or an unparseable URL — is treated as production.
 *
 * Exported so the migration guard reuses this one definition instead of keeping a
 * second list that could drift from it.
 */
export const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "db"]);

/**
 * Only the environment flags that can mark a deployment are read here. Both
 * are optional: a real environment usually has neither, one or the other.
 */
export type SeedGuardEnv = Partial<Pick<NodeJS.ProcessEnv, "NODE_ENV" | "VERCEL">>;

/** Lower-cases a host and drops the brackets kept around an IPv6 literal. */
function normalizeHost(host: string): string {
  return host.trim().replace(/^\[|\]$/g, "").toLowerCase();
}

/** `decodeURIComponent` without throwing; mirrors the driver's own `decode`. */
function decodeHost(host: string): string {
  try {
    return decodeURIComponent(host);
  } catch {
    return host;
  }
}

/**
 * Splits one authority or `?host=` value into hosts the way the `postgres` driver
 * does: on commas, accepting `[::1]:5432` and `host:port`. A present-but-empty
 * value yields an empty entry, which is never a local host, so it is refused
 * rather than ignored.
 */
function splitHosts(hostspec: string): string[] {
  return hostspec.split(",").map((entry) => {
    const match = entry.match(/^\[([^\]]*)\](?::(\d*))?$/) || entry.match(/^([^:]*)(?::(\d*))?$/);
    return normalizeHost(decodeHost(match ? match[1] : entry));
  });
}

type ParsedDatabaseUrl = {
  /** The authority, from after `://` up to the first `/` or `?` — the driver's slice. */
  authority: string;
  /** The hosts the driver splits from that authority. */
  authorityHosts: string[];
  /** The query parameters, read from the driver's reconstructed tail. */
  searchParams: URLSearchParams;
};

/**
 * Parses exactly what the `postgres` driver's `parseUrl` reads: the authority ends
 * at the first `/` or `?` — not at `#` — and the query string comes from a
 * `postgres://` URL rebuilt from the tail alone. `null` when the URL is not a
 * `scheme://` URL or its tail cannot be parsed.
 */
function parseDatabaseUrl(url: string): ParsedDatabaseUrl | null {
  const schemeIndex = url.indexOf("://");
  if (schemeIndex === -1) return null;

  const rest = url.slice(schemeIndex + 3);
  const end = rest.search(/[/?]/);
  const authority = end === -1 ? rest : rest.slice(0, end);

  let searchParams: URLSearchParams;
  try {
    searchParams = new URL(`postgres://x${end === -1 ? "" : rest.slice(end)}`).searchParams;
  } catch {
    return null;
  }

  const at = authority.lastIndexOf("@");
  const hostspec = at === -1 ? authority : authority.slice(at + 1);

  return { authority, authorityHosts: splitHosts(hostspec), searchParams };
}

/**
 * The hosts the `postgres` driver will actually use for `url`, or `null` when they
 * cannot be determined: the URL does not parse, or its authority carries a `#`,
 * which the driver's own parser would let hide a comma-separated host list.
 *
 * The driver honours a `?host=` query parameter and a comma-separated host list;
 * when the parameter is present it replaces the URL host entirely. A guard that
 * read only `new URL(url).hostname` would let a file-only URL move the command to
 * a host nobody named, so the seed guard and the migration guard both reason about
 * these effective hosts. Nothing here dials: the hosts come from the URL text.
 */
export function effectiveDatabaseHosts(url: string): string[] | null {
  const parsed = parseDatabaseUrl(url);
  if (parsed === null) return null;

  // The driver's `parseUrl` stops the authority at `/` or `?`, not at `#`, so a
  // fragment can smuggle a host list past a `new URL().hostname` check. Refuse any
  // authority that carries one rather than trying to guess its intent.
  if (parsed.authority.includes("#")) return null;

  const overrides = parsed.searchParams.getAll("host");
  if (overrides.length > 0) return overrides.flatMap((value) => splitHosts(value));

  return parsed.authorityHosts;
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

  const hosts = effectiveDatabaseHosts(resolveUrl());
  if (hosts === null || hosts.length === 0) {
    return "the database URL does not point at a local development host";
  }

  const offending = hosts.find((host) => !LOCAL_DATABASE_HOSTS.has(host));
  if (offending === undefined) return null;
  if (offending === "") return "the database URL does not point at a local development host";

  return `the database host "${offending}" is not a local development host`;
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
