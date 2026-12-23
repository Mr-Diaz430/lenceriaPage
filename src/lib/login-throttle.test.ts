import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/db";
import {
  activeCount,
  createLoginThrottle,
  databaseLoginAttemptStore,
  isWindowExpired,
  type LoginAttemptRow,
  type LoginAttemptStore,
} from "./login-throttle";

/**
 * In-memory implementation of the database seam. It mirrors the SQL upsert: one
 * row per key, incremented inside the window and restarted once the window
 * elapsed. The unit tests only ever need this seam, never Postgres.
 */
function memoryStore(): LoginAttemptStore & { rows: Map<string, LoginAttemptRow> } {
  const rows = new Map<string, LoginAttemptRow>();
  return {
    rows,
    async read(key) {
      return rows.get(key) ?? null;
    },
    async record(key, now, windowMs) {
      const current = rows.get(key);
      const active =
        current !== undefined && !isWindowExpired(current.windowStartedAt, now, windowMs);
      const row = active
        ? { count: current.count + 1, windowStartedAt: current.windowStartedAt }
        : { count: 1, windowStartedAt: now };
      rows.set(key, row);
      return row;
    },
    async clear(key) {
      rows.delete(key);
    },
  };
}

describe("window arithmetic", () => {
  it("expires a window exactly when the window elapsed", () => {
    expect(isWindowExpired(0, 999, 1_000)).toBe(false);
    expect(isWindowExpired(0, 1_000, 1_000)).toBe(true);
    expect(isWindowExpired(0, 1_001, 1_000)).toBe(true);
  });

  it("counts nothing for a missing or expired window", () => {
    expect(activeCount(null, 0, 1_000)).toBe(0);
    expect(activeCount({ count: 3, windowStartedAt: 0 }, 500, 1_000)).toBe(3);
    expect(activeCount({ count: 5, windowStartedAt: 0 }, 1_000, 1_000)).toBe(0);
  });
});

describe("createLoginThrottle", () => {
  it("blocks a client after the failed-attempt limit inside the window", async () => {
    const throttle = createLoginThrottle({ limit: 2, windowMs: 1_000 }, memoryStore());

    expect(await throttle.isBlocked("client", 0)).toBe(false);
    await throttle.recordFailure("client", 0);
    expect(await throttle.isBlocked("client", 10)).toBe(false);
    await throttle.recordFailure("client", 20);
    expect(await throttle.isBlocked("client", 30)).toBe(true);
  });

  it("blocks exactly at the fifth default attempt, not before", async () => {
    const throttle = createLoginThrottle({}, memoryStore());

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await throttle.recordFailure("client", attempt);
      expect(await throttle.isBlocked("client", attempt)).toBe(false);
    }

    await throttle.recordFailure("client", 5);
    expect(await throttle.isBlocked("client", 5)).toBe(true);
  });

  it("forgets attempts older than the window", async () => {
    const throttle = createLoginThrottle({ limit: 1, windowMs: 1_000 }, memoryStore());

    await throttle.recordFailure("client", 0);
    expect(await throttle.isBlocked("client", 500)).toBe(true);
    expect(await throttle.isBlocked("client", 1_500)).toBe(false);
  });

  it("starts a fresh window once the previous one elapsed", async () => {
    const throttle = createLoginThrottle({ limit: 2, windowMs: 1_000 }, memoryStore());

    await throttle.recordFailure("client", 0);
    await throttle.recordFailure("client", 10);
    expect(await throttle.isBlocked("client", 20)).toBe(true);

    // The window is over: the next failure opens a new window with count 1, so
    // one more attempt is still allowed before the limit is reached again.
    await throttle.recordFailure("client", 2_000);
    expect(await throttle.isBlocked("client", 2_000)).toBe(false);
    await throttle.recordFailure("client", 2_010);
    expect(await throttle.isBlocked("client", 2_010)).toBe(true);
  });

  it("tracks each client separately and clears on success", async () => {
    const throttle = createLoginThrottle({ limit: 1, windowMs: 1_000 }, memoryStore());

    await throttle.recordFailure("a", 0);
    expect(await throttle.isBlocked("b", 0)).toBe(false);
    await throttle.clear("a");
    expect(await throttle.isBlocked("a", 0)).toBe(false);
  });

  it("surfaces a store outage so the caller can refuse the attempt", async () => {
    const outage = new Error("base de datos no disponible");
    const broken: LoginAttemptStore = {
      read: async () => {
        throw outage;
      },
      record: async () => {
        throw outage;
      },
      clear: async () => {},
    };
    const throttle = createLoginThrottle({}, broken);

    await expect(throttle.isBlocked("client", 0)).rejects.toThrow("base de datos no disponible");
    await expect(throttle.recordFailure("client", 0)).rejects.toThrow(
      "base de datos no disponible",
    );
  });

  it("does not fail a successful login when clearing the counter fails", async () => {
    const store: LoginAttemptStore = {
      read: async () => null,
      record: async () => ({ count: 1, windowStartedAt: 0 }),
      clear: async () => {
        throw new Error("base de datos no disponible");
      },
    };
    const throttle = createLoginThrottle({}, store);

    await expect(throttle.clear("client")).resolves.toBeUndefined();
  });
});

/**
 * A drizzle-shaped database whose expired-window cleanup always fails. Both
 * spellings of the prune are stubbed so the assertion is about the store
 * swallowing the failure, not about the statement the prune happens to use.
 */
function databaseWithFailingPrune(): Database {
  const failure = new Error("la limpieza falló");
  const inserted = { count: 7, windowStartedAt: new Date(12_345) };
  return {
    execute: async () => {
      throw failure;
    },
    delete: () => ({ where: () => Promise.reject(failure) }),
    insert: () => ({
      values: () => ({
        onConflictDoUpdate: () => ({ returning: async () => [inserted] }),
      }),
    }),
  } as unknown as Database;
}

describe("databaseLoginAttemptStore", () => {
  it("completes the attempt even when the expired-window cleanup fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const store = databaseLoginAttemptStore(databaseWithFailingPrune());

      // T26: the prune is best effort, so its failure is logged and the attempt
      // still records and returns the stored window.
      await expect(store.record("client", 1_000, 1_000)).resolves.toEqual({
        count: 7,
        windowStartedAt: 12_345,
      });
      expect(logged).toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });
});
