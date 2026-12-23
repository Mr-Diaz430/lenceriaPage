import { eq, sql } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import { loginAttempts } from "@/db/schema";

/**
 * S19: the failed-login budget lives in the database, not in per-process memory,
 * so every serverless instance enforces the same limit and a redeploy cannot
 * reset it.
 */
export type LoginThrottle = {
  /** True while `key` already spent the whole attempt budget inside the window. */
  isBlocked: (key: string, now?: number) => Promise<boolean>;
  /** Records one failed attempt for `key`. */
  recordFailure: (key: string, now?: number) => Promise<void>;
  /** Forgets every attempt for `key` (called on a successful login). */
  clear: (key: string) => Promise<void>;
};

export type LoginThrottleOptions = {
  limit?: number;
  windowMs?: number;
};

/** One stored fixed window: how many failures it holds and when it started. */
export type LoginAttemptRow = {
  count: number;
  /** Epoch milliseconds of the first failure in the current window. */
  windowStartedAt: number;
};

/**
 * The database seam. It is injected so the throttle is unit-testable without
 * Postgres, and so the integration tests can point two instances at the same
 * database through independent connections.
 */
export type LoginAttemptStore = {
  /** Reads the stored window for `key`, or `null` when the key has no row. */
  read: (key: string) => Promise<LoginAttemptRow | null>;
  /**
   * Atomically records one failure and returns the resulting window. Inside the
   * window it increments the count; once the window elapsed it starts a new one
   * at 1. The decision runs in a single statement, so concurrent callers cannot
   * read a stale count and lose a write.
   */
  record: (key: string, now: number, windowMs: number) => Promise<LoginAttemptRow>;
  /** Deletes the row for `key`. */
  clear: (key: string) => Promise<void>;
};

const DEFAULT_LIMIT = 5;
const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

/**
 * S19/T23: the maximum number of expired windows a single prune may delete. The
 * prune sits on the login write path, so it has to stay a small, predictable
 * statement: without this bound one failed login would try to delete the whole
 * expired backlog at once, which an attacker rotating client keys can grow
 * without limit (R4-001).
 */
export const LOGIN_ATTEMPT_PRUNE_LIMIT = 500;

/** Pure window arithmetic: a window started at `windowStartedAt` expires at `windowMs`. */
export function isWindowExpired(windowStartedAt: number, now: number, windowMs: number): boolean {
  return now - windowStartedAt >= windowMs;
}

/**
 * Pure boundary: the failures that still count at `now`. A missing or expired
 * window reads as zero, so the attempt budget resets after the window passes.
 */
export function activeCount(row: LoginAttemptRow | null, now: number, windowMs: number): number {
  if (row === null) return 0;
  return isWindowExpired(row.windowStartedAt, now, windowMs) ? 0 : row.count;
}

/**
 * The production store: one upserted row per key in `login_attempts`.
 *
 * T26(b) — the database is resolved lazily, on every call and never at import
 * time, so importing this module (for example through a server action) opens no
 * connection and an environment without `DATABASE_URL` fails on the first real
 * attempt instead of while the module graph loads. The optional `db` argument
 * is the same seam the integration tests use to point two instances at one
 * database through independent connections.
 */
export function databaseLoginAttemptStore(db?: Database): LoginAttemptStore {
  const resolve = () => db ?? getDb();

  return {
    async read(key) {
      const [row] = await resolve()
        .select({ count: loginAttempts.count, windowStartedAt: loginAttempts.windowStartedAt })
        .from(loginAttempts)
        .where(eq(loginAttempts.key, key))
        .limit(1);
      return row ? { count: row.count, windowStartedAt: row.windowStartedAt.getTime() } : null;
    },
    async record(key, now, windowMs) {
      // Raw `sql` parameters reach postgres-js unmapped, so they travel as ISO
      // strings with an explicit cast (a bare `Date` is rejected by the driver).
      const at = new Date(now).toISOString();
      const cutoff = new Date(now - windowMs).toISOString();
      const database = resolve();

      // Prune a bounded slice of the expired windows first so the table stays
      // bounded by the keys seen inside the current window instead of every key
      // that ever failed (the key is attacker-controlled). This runs on the write
      // path, so no cron is needed.
      await pruneExpiredAttempts(database, cutoff);

      const [row] = await database
        .insert(loginAttempts)
        .values({ key, count: 1, windowStartedAt: new Date(now) })
        .onConflictDoUpdate({
          target: loginAttempts.key,
          set: {
            count: sql`case when ${loginAttempts.windowStartedAt} <= ${cutoff}::timestamptz then 1 else ${loginAttempts.count} + 1 end`,
            windowStartedAt: sql`case when ${loginAttempts.windowStartedAt} <= ${cutoff}::timestamptz then ${at}::timestamptz else ${loginAttempts.windowStartedAt} end`,
          },
        })
        .returning({ count: loginAttempts.count, windowStartedAt: loginAttempts.windowStartedAt });
      return { count: row.count, windowStartedAt: row.windowStartedAt.getTime() };
    },
    async clear(key) {
      await resolve().delete(loginAttempts).where(eq(loginAttempts.key, key));
    },
  };
}

/**
 * T23/T26 — deletes expired windows, at most `LOGIN_ATTEMPT_PRUNE_LIMIT` per
 * call, oldest first. The `window_started_at` index keeps both this delete and
 * the `read` lookup off a sequential scan as the table grows.
 *
 * It is best effort (T26a): it runs on the write path of a login attempt, so a
 * cleanup failure must never fail the attempt. The failure is logged and the
 * login continues; the rows left behind are harmless because a window that
 * already expired reads as zero attempts (`activeCount`).
 *
 * Race with the upsert that follows (R1-THROTTLE-PRUNE-RACE): the delete and the
 * upsert are two separate auto-committed statements, so another instance can
 * prune between them and this prune can itself remove the current key's row.
 * What a concurrent prune *can* do is limited to rows whose window already
 * expired, `window_started_at <= now - windowMs`; it can never delete the row
 * this attempt is about to write, whose `window_started_at` is `now`, so an
 * in-flight window is never lost. What it *cannot* do is change the outcome for
 * an expired window: `activeCount` already reads it as zero, and the upsert's
 * `on conflict` branch restarts it at count 1, exactly what the
 * delete-then-insert pair produces.
 */
async function pruneExpiredAttempts(database: Database, cutoff: string): Promise<void> {
  try {
    await database.execute(sql`
      delete from ${loginAttempts}
      where ${loginAttempts.key} in (
        select ${loginAttempts.key}
        from ${loginAttempts}
        where ${loginAttempts.windowStartedAt} <= ${cutoff}::timestamptz
        order by ${loginAttempts.windowStartedAt}
        limit ${LOGIN_ATTEMPT_PRUNE_LIMIT}
      )
    `);
  } catch (error) {
    console.error("No se pudieron limpiar las ventanas de intentos de acceso vencidas", error);
  }
}

/**
 * Database-backed throttle. Defaults: 5 failed attempts per 15 minutes per key
 * (S19). Store errors propagate so the caller can refuse the attempt instead of
 * silently turning an outage into an open door; the clock is injectable so the
 * behaviour is deterministic in tests.
 */
export function createLoginThrottle(
  options: LoginThrottleOptions = {},
  store: LoginAttemptStore = databaseLoginAttemptStore(),
): LoginThrottle {
  const limit = options.limit ?? DEFAULT_LIMIT;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;

  return {
    async isBlocked(key, now = Date.now()) {
      const row = await store.read(key);
      return activeCount(row, now, windowMs) >= limit;
    },
    async recordFailure(key, now = Date.now()) {
      await store.record(key, now, windowMs);
    },
    async clear(key) {
      try {
        await store.clear(key);
      } catch (error) {
        // Best effort: a stale counter expires with its window, and a successful
        // login must not fail because the cleanup could not run.
        console.error("No se pudo limpiar el contador de intentos de acceso", error);
      }
    },
  };
}
