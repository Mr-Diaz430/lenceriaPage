import { sql } from "drizzle-orm";
import { z } from "zod";
import { site } from "@/config/site";
import { texts } from "@/config/texts";
import { getDb, type Database } from "@/db";
import { settings } from "@/db/schema";

/**
 * Server-only guard (S10). Next.js resolves `import "server-only"` internally,
 * but this project ships no extra dependency (S11), so the module stops loudly
 * instead of silently leaking into a browser bundle.
 */
if (typeof window !== "undefined") {
  throw new Error("src/lib/settings.ts is server-only and must not run on the client.");
}

/** A stored `settings` row; `updatedAt` is not part of the merge. */
export type SettingsRow = { key: string; value: string };

/**
 * Logical setting name -> persisted row key. Later stages add their keys here so
 * nothing drifts into string literals at the call sites.
 */
export const SETTINGS_KEYS = {
  siteName: "site.name",
  whatsappNumber: "site.whatsapp",
  aboutText: "site.about",
  shippingText: "site.shipping",
} as const;

export type SettingsKey = keyof typeof SETTINGS_KEYS;

export type Settings = Record<SettingsKey, string>;

/**
 * The editable fields a save carries. A key that is missing from `FormData` is
 * absent here, so `createSettingsStore` skips it instead of writing `undefined`.
 */
export type SettingsWrite = Partial<Record<SettingsKey, string>>;

/** Field-level messages the panel form shows after a rejected save. */
export type SettingsFieldErrors = Partial<Record<SettingsKey | "form", string>>;

/** Provisional values from `src/config/site.ts` and `src/config/texts.ts` (L3-d). */
export const SETTINGS_DEFAULTS: Settings = {
  siteName: site.name,
  whatsappNumber: site.whatsappNumber,
  aboutText: texts.aboutText,
  shippingText: texts.shippingText,
};

/**
 * Merges stored rows over the defaults. Only keys named in `SETTINGS_KEYS` are
 * read, so an unknown key is ignored; a row that is absent or blank keeps the
 * config fallback and the site never breaks (L3-d).
 */
export function mergeSettings(
  rows: readonly SettingsRow[],
  defaults: Settings = SETTINGS_DEFAULTS,
): Settings {
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const merged = { ...defaults };

  for (const name of Object.keys(SETTINGS_KEYS) as SettingsKey[]) {
    const value = stored.get(SETTINGS_KEYS[name])?.trim();
    if (value) merged[name] = value;
  }

  return merged;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

/** What the owner may type in a phone field: digits with the usual separators. */
const WHATSAPP_PATTERN = /^\+?[\d\s().-]+$/;
const WHATSAPP_MIN_DIGITS = 8;
const WHATSAPP_MAX_DIGITS = 15;

/**
 * Keeps the number the way the owner typed it (`+54 381 472 8682`) as long as it
 * reads like a phone; returns `null` for anything else so the form can ask again.
 * The digits-only form used in `wa.me` links comes from `whatsappDigits`.
 */
export function normalizeWhatsappNumber(value: string): string | null {
  const trimmed = value.trim();
  if (!WHATSAPP_PATTERN.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < WHATSAPP_MIN_DIGITS || digits.length > WHATSAPP_MAX_DIGITS) return null;

  return trimmed;
}

const settingsSchema = z.object({
  siteName: z
    .string({ error: "Escribí el nombre de la tienda." })
    .trim()
    .min(2, "Escribí el nombre de la tienda.")
    .max(80, "El nombre es muy largo."),
  whatsappNumber: z
    .string({ error: "Escribí el número de WhatsApp." })
    .trim()
    .min(1, "Escribí el número de WhatsApp."),
  aboutText: z
    .string({ error: "El texto no es válido." })
    .max(4000, "El texto es muy largo.")
    .optional(),
  shippingText: z
    .string({ error: "El texto no es válido." })
    .max(4000, "El texto es muy largo.")
    .optional(),
});

export type SettingsWriteRaw = {
  siteName?: unknown;
  whatsappNumber?: unknown;
  aboutText?: unknown;
  shippingText?: unknown;
};

/**
 * Validates what the panel posted. The store name and the WhatsApp number are
 * required and the number must look like a phone; the two texts may be left
 * blank on purpose, because a blank row falls back to the original text. The
 * store name is trimmed and the number kept as typed.
 */
export function validateSettingsWrite(
  raw: SettingsWriteRaw,
): { ok: true; value: SettingsWrite } | { ok: false; errors: SettingsFieldErrors } {
  const parsed = settingsSchema.safeParse(raw);
  const errors: SettingsFieldErrors = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !(field in errors)) {
        errors[field as keyof SettingsFieldErrors] = issue.message;
      }
    }
    return { ok: false, errors };
  }

  const whatsappNumber = normalizeWhatsappNumber(parsed.data.whatsappNumber);
  if (whatsappNumber === null) {
    return {
      ok: false,
      errors: {
        whatsappNumber: "Poné el número con el código de área, por ejemplo +54 381 472 8682.",
      },
    };
  }

  const value: SettingsWrite = {
    siteName: parsed.data.siteName,
    whatsappNumber,
  };
  if (parsed.data.aboutText !== undefined) value.aboutText = parsed.data.aboutText.trim();
  if (parsed.data.shippingText !== undefined) value.shippingText = parsed.data.shippingText.trim();

  return { ok: true, value };
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type SettingsStore = {
  read(): Promise<SettingsRow[]>;
  save(entries: SettingsWrite): Promise<void>;
};

/**
 * Builds the read/write operations the site and the panel use, on the database
 * it is given. Pages and the server action pass `getDb()`; tests pass the real
 * database or a fake. Saving upserts each key, so a value is never duplicated.
 */
export function createSettingsStore(db: Database): SettingsStore {
  return {
    read() {
      return db.select({ key: settings.key, value: settings.value }).from(settings);
    },

    async save(entries) {
      const rows = (Object.keys(SETTINGS_KEYS) as SettingsKey[])
        .filter((name) => entries[name] !== undefined)
        .map((name) => ({ key: SETTINGS_KEYS[name], value: entries[name] as string }));

      // A form that omitted every key is a no-op, not a crash (T8).
      if (rows.length === 0) return;

      await db
        .insert(settings)
        .values(rows)
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: sql`excluded.value`, updatedAt: sql`now()` },
        });
    },
  };
}

/** Reads the rows that back the settings; replaced by a fake in tests. */
export type SettingsSource = () => Promise<SettingsRow[]>;

async function readSettingsRows(): Promise<SettingsRow[]> {
  return createSettingsStore(getDb()).read();
}

/** Editable site data, config values as fallback, for the storefront (S5). */
export async function getSettings(
  source: SettingsSource = readSettingsRows,
): Promise<Settings> {
  return mergeSettings(await source());
}
