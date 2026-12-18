import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { settings } from "@/db/schema";
import { texts } from "@/config/texts";
import {
  createSettingsStore,
  getSettings,
  SETTINGS_DEFAULTS,
  SETTINGS_KEYS,
} from "@/lib/settings";

/**
 * Integration checks against the development database (L3-g): they prove the
 * panel's write really lands in `settings` and that clearing a value brings the
 * code default back, instead of only testing the pure merge.
 */
async function canReachDatabase(): Promise<boolean> {
  try {
    const client = await import("postgres").then((module) =>
      module.default(databaseUrl(), { max: 1, prepare: false, connect_timeout: 5 }),
    );
    await client`select 1`;
    await client.end({ timeout: 5 });
    return true;
  } catch {
    return false;
  }
}

const databaseReady = await canReachDatabase();

/** Every key this test may touch, so its assertions never look at other rows. */
const KEYS = Object.values(SETTINGS_KEYS);

/**
 * The rows that already existed for our keys, kept so the test restores the
 * database exactly as it found it (never assume the table starts empty).
 */
const originalRows = new Map<string, string>();

if (databaseReady) {
  const existing = await getDb()
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, KEYS));
  for (const row of existing) originalRows.set(row.key, row.value);
}

afterAll(async () => {
  if (databaseReady) {
    await getDb().delete(settings).where(inArray(settings.key, KEYS));
    const restore = [...originalRows.entries()].map(([key, value]) => ({ key, value }));
    if (restore.length > 0) await getDb().insert(settings).values(restore);
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("settings against the database", () => {
  it("saves, reads back and falls back to the code default when a value is cleared", async () => {
    const store = createSettingsStore(getDb());

    await store.save({
      siteName: "Boutique Luna",
      whatsappNumber: "+54 381 472 8682",
      aboutText: "Nuestro texto propio.",
      shippingText: "Nuestro envío propio.",
    });

    const saved = await getSettings();
    expect(saved.siteName).toBe("Boutique Luna");
    expect(saved.whatsappNumber).toBe("+54 381 472 8682");
    expect(saved.aboutText).toBe("Nuestro texto propio.");
    expect(saved.shippingText).toBe("Nuestro envío propio.");

    // Clearing the about text writes a blank row, and the reader falls back.
    await store.save({ aboutText: "" });

    const cleared = await getSettings();
    expect(cleared.aboutText).toBe(texts.aboutText);
    expect(cleared.aboutText).toBe(SETTINGS_DEFAULTS.aboutText);
    expect(cleared.shippingText).toBe("Nuestro envío propio.");

    // Upsert, not insert-and-duplicate: saving the same key twice keeps one row.
    await store.save({ siteName: "Boutique Luna" });
    const nameRows = await getDb()
      .select({ key: settings.key })
      .from(settings)
      .where(eq(settings.key, SETTINGS_KEYS.siteName));
    expect(nameRows).toHaveLength(1);
  });
});
