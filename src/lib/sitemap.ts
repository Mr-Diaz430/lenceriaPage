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

/** The URL local development falls back to; a deployment never uses it (T24). */
const LOCAL_DEV_BASE_URL = "http://localhost:3000";

/**
 * The base URL every sitemap and robots URL is built from (T17, S18). It comes
 * from configuration -- a deployment sets `SITE_URL` to the canonical host --
 * never from a hardcoded domain.
 *
 * T24: the localhost fallback exists only while `NODE_ENV` is `development`. A
 * self-hosted production runtime (`NODE_ENV=production` without `VERCEL`) and a
 * Vercel deploy both throw instead of advertising localhost in a sitemap or
 * robots file, mirroring the deployment guard in `src/db/seed-guard.ts`.
 *
 * T27: this is the single place the base URL is normalized (trailing slashes
 * stripped). Callers pass the result straight into URL construction; the
 * sitemap builder does not repeat the normalization. `src/config/site.ts` has
 * no canonical URL today; single-sourcing one there is a follow-up outside this
 * task's edit surfaces (see the work unit report).
 */
export function siteBaseUrl(env: SitemapEnv = process.env): string {
  const fromEnv = env.SITE_URL?.trim();
  if (fromEnv) return normalizeBaseUrl(fromEnv);
  if (env.NODE_ENV === "development" && !env.VERCEL) return LOCAL_DEV_BASE_URL;
  throw new Error("SITE_URL is required outside local development.");
}

/** The only base-URL normalization (T27): strip trailing slashes, nothing else. */
function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function absoluteUrl(baseUrl: string, path: string): string {
  return path === "/" ? `${baseUrl}/` : `${baseUrl}${path}`;
}

function lastModified(value: Date | string | null | undefined): Date | undefined {
  if (value === null || value === undefined) return undefined;
  return value instanceof Date ? value : new Date(value);
}

function entry(url: string, updatedAt?: Date | string | null): MetadataRoute.Sitemap[number] {
  const modified = lastModified(updatedAt);
  return modified ? { url, lastModified: modified } : { url };
}

/** A stable, locale-independent slug order so two runs emit identical bytes (T28). */
function bySlug(a: { slug: string }, b: { slug: string }): number {
  if (a.slug < b.slug) return -1;
  if (a.slug > b.slug) return 1;
  return 0;
}

/**
 * Builds the sitemap entries for the given rows: the home page and the static
 * storefront pages first, then every live category, then every product.
 *
 * T28: the catalog query has no `ORDER BY`, so categories and products are
 * sorted here by slug. The same rows in any input order produce byte-identical
 * output.
 *
 * `input.baseUrl` must already be normalized (see `siteBaseUrl`, T27).
 */
export function buildSitemapEntries(input: SitemapInput): MetadataRoute.Sitemap {
  const { baseUrl, products, categories } = input;

  const staticEntries = SITEMAP_STATIC_PATHS.map((path) => entry(absoluteUrl(baseUrl, path)));

  const categoryEntries = categories
    // S18/S1: an archived category is not indexable, so it never enters the sitemap.
    .filter((category) => !category.archivedAt)
    .sort(bySlug)
    .map((category) =>
      entry(absoluteUrl(baseUrl, `/categoria/${category.slug}`), category.updatedAt),
    );

  const productEntries = [...products]
    .sort(bySlug)
    .map((product) =>
      entry(absoluteUrl(baseUrl, `/producto/${product.slug}`), product.updatedAt),
    );

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
