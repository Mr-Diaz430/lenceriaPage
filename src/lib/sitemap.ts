import type { MetadataRoute } from "next";

/**
 * Sitemap mapping (T17, S18).
 *
 * `buildSitemapEntries` turns catalog rows into the URL entries the `sitemap.ts`
 * metadata route serves. It takes plain rows, so the mapping is testable without
 * a database; `src/app/sitemap.ts` reads the rows through the storefront catalog
 * helpers and passes them here.
 *
 * S18 — only indexable storefront routes are listed. An archived category keeps
 * serving its page (S1) but is not indexable, so it is dropped here using the
 * same `archivedAt` rule the category page's `robots` metadata applies.
 */

/** The static storefront pages that exist and are indexable (T17, S18). */
export const SITEMAP_STATIC_PATHS = [
  "/",
  "/quienes-somos",
  "/envios-y-cambios",
  "/terminos",
  "/privacidad",
  "/arrepentimiento",
] as const;

/** A product row the sitemap needs: its public slug and, when the row carries one, a timestamp. */
export type SitemapProductRow = {
  slug: string;
  updatedAt?: Date | string | null;
};

/** A category row: its public slug, its archive state and an optional timestamp. */
export type SitemapCategoryRow = {
  slug: string;
  /** `null` while visible; a date once archived (S1), which keeps it out of the sitemap. */
  archivedAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

export type SitemapInput = {
  baseUrl: string;
  products: readonly SitemapProductRow[];
  categories: readonly SitemapCategoryRow[];
};

/** The environment keys the base URL resolution reads. */
export type SitemapEnv = Record<string, string | undefined>;

/**
 * The base URL every sitemap and robots URL is built from (T17, S18). It comes
 * from configuration -- a deployment sets `SITE_URL` to the canonical host --
 * never from a hardcoded domain, and mirrors `databaseUrl()` in `src/db/index.ts`:
 * a local fallback, a loud failure in a deployment. `src/config/site.ts` has no
 * canonical URL today; single-sourcing one there is a follow-up outside this
 * task's edit surfaces (see the work unit report).
 */
export function siteBaseUrl(env: SitemapEnv = process.env): string {
  const fromEnv = env.SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (env.VERCEL) throw new Error("SITE_URL is required in a deployment.");
  return "http://localhost:3000";
}

function absoluteUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  return path === "/" ? `${base}/` : `${base}${path}`;
}

function lastModified(value: Date | string | null | undefined): Date | undefined {
  if (value === null || value === undefined) return undefined;
  return value instanceof Date ? value : new Date(value);
}

function entry(url: string, updatedAt?: Date | string | null): MetadataRoute.Sitemap[number] {
  const modified = lastModified(updatedAt);
  return modified ? { url, lastModified: modified } : { url };
}

/**
 * Builds the sitemap entries for the given rows: the home page and the static
 * storefront pages first, then every live category, then every product.
 */
export function buildSitemapEntries(input: SitemapInput): MetadataRoute.Sitemap {
  const { baseUrl, products, categories } = input;

  const staticEntries = SITEMAP_STATIC_PATHS.map((path) => entry(absoluteUrl(baseUrl, path)));

  const categoryEntries = categories
    // S18/S1: an archived category is not indexable, so it never enters the sitemap.
    .filter((category) => !category.archivedAt)
    .map((category) =>
      entry(absoluteUrl(baseUrl, `/categoria/${category.slug}`), category.updatedAt),
    );

  const productEntries = products.map((product) =>
    entry(absoluteUrl(baseUrl, `/producto/${product.slug}`), product.updatedAt),
  );

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
