import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb, type Database } from "@/db";
import * as schema from "@/db/schema";
import { loginAttempts } from "@/db/schema";
import {
  createLoginThrottle,
  databaseLoginAttemptStore,
  type LoginAttemptStore,
  type LoginThrottleOptions,
} from "@/lib/login-throttle";

/**
 * S19 acceptance checks against a real Postgres: the failed-login budget must
 * live in the database, so two independent throttle instances (each with its own
 * connection, as two serverless instances would have) enforce the same limit and
 * concurrent failures are never lost.
 *
 * The development database is shared with the other integration files, so every
 * test uses its own random key and deletes it in `finally`; no other test reads
 * `login_attempts`.
 */
async function canReachDatabase(): Promise<boolean> {
  try {
    const client = postgres(databaseUrl(), { max: 1, prepare: false, connect_timeout: 5 });
    await client`select 1`;
    await client.end({ timeout: 5 });
    return true;
  } catch {
    return false;
  }
}

const databaseReady = await canReachDatabase();

/** A key no other run can reuse, kept under the column's 64 characters. */
function uniqueKey(): string {
  return `it-${randomUUID()}`;
}

/** One "serverless instance": its own connection and its own throttle object. */
async function instance(options: LoginThrottleOptions = {}): Promise<{
  throttle: ReturnType<typeof createLoginThrottle>;
  store: LoginAttemptStore;
  close: () => Promise<void>;
}> {
  const client = postgres(databaseUrl(), { max: 1, prepare: false, connect_timeout: 5 });
  const db: Database = drizzle(client, { schema });
  const store = databaseLoginAttemptStore(db);
  return {
    throttle: createLoginThrottle(options, store),
    store,
    close: () => client.end({ timeout: 5 }),
  };
}

async function rowExists(key: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ key: loginAttempts.key })
    .from(loginAttempts)
    .where(eq(loginAttempts.key, key));
  return row !== undefined;
}

async function storedCount(key: string): Promise<number | undefined> {
  const [row] = await getDb()
    .select({ count: loginAttempts.count })
    .from(loginAttempts)
    .where(eq(loginAttempts.key, key));
  return row?.count;
}

async function deleteKey(key: string): Promise<void> {
  await getDb().delete(loginAttempts).where(eq(loginAttempts.key, key));
}

afterAll(async () => {
  await closeDb();
});

describe.skipIf(!databaseReady)("login throttle across instances", () => {
  it("enforces the same limit from a second instance that saw no failures in memory", async () => {
    const key = uniqueKey();
    const first = await instance();
    const second = await instance();
    try {
      // Instance A spends the whole budget.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await first.throttle.recordFailure(key, Date.now());
      }

      // Instance B carries its own memory but shares the database, so the limit
      // must already hold for it: this is the defect the task exists to fix.
      expect(await second.throttle.isBlocked(key)).toBe(true);
      expect(await storedCount(key)).toBe(5);
    } finally {
      await deleteKey(key);
      await first.close();
      await second.close();
    }
  });

  it("shares one budget when two instances interleave their failures", async () => {
    const key = uniqueKey();
    const first = await instance();
    const second = await instance();
    try {
      await first.throttle.recordFailure(key, Date.now());
      await first.throttle.recordFailure(key, Date.now());
      await first.throttle.recordFailure(key, Date.now());
      await second.throttle.recordFailure(key, Date.now());
      await second.throttle.recordFailure(key, Date.now());

      expect(await first.throttle.isBlocked(key)).toBe(true);
      expect(await second.throttle.isBlocked(key)).toBe(true);
      expect(await storedCount(key)).toBe(5);
    } finally {
      await deleteKey(key);
      await first.close();
      await second.close();
    }
  });

  it("does not lose counts when failures are written concurrently", async () => {
    const key = uniqueKey();
    const first = await instance();
    const second = await instance();
    const total = 12;
    try {
      // Fire every write in parallel, alternating the two connections, so the
      // atomic upsert is exercised by truly overlapping transactions.
      await Promise.all(
        Array.from({ length: total }, (_, index) =>
          index % 2 === 0
            ? first.throttle.recordFailure(key, Date.now())
            : second.throttle.recordFailure(key, Date.now()),
        ),
      );

      expect(await storedCount(key)).toBe(total);
      expect(await first.throttle.isBlocked(key)).toBe(true);
    } finally {
      await deleteKey(key);
      await first.close();
      await second.close();
    }
  });

  it("prunes an expired window instead of growing with distinct keys", async () => {
    const windowMs = 1_000;
    const staleKey = uniqueKey();
    const freshKey = uniqueKey();
    const first = await instance({ windowMs });
    const second = await instance({ windowMs });
    try {
      const startedAt = Date.now();
      await first.throttle.recordFailure(staleKey, startedAt);
      expect(await rowExists(staleKey)).toBe(true);

      // A later failure, one full window after the stale key's window started,
      // must sweep the stale row: the table keeps active windows only.
      await second.throttle.recordFailure(freshKey, startedAt + windowMs + 1);

      expect(await rowExists(staleKey)).toBe(false);
      expect(await rowExists(freshKey)).toBe(true);
    } finally {
      await deleteKey(staleKey);
      await deleteKey(freshKey);
      await first.close();
      await second.close();
    }
  });
});
