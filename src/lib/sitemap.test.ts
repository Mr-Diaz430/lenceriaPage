import { describe, expect, it } from "vitest";
import { SITEMAP_STATIC_PATHS, buildSitemapEntries, siteBaseUrl } from "./sitemap";

/**
 * Sitemap mapping (T17, S18), through its public output only.
 *
 * S18 — the generated sitemap lists the indexable storefront routes and keeps
 * archived category pages out of the index. These tests run without a database:
 * plain rows in, URL entries out.
 */

const BASE_URL = "https://tienda.example";

const ACTIVE_CATEGORY = { slug: "corpinos", archivedAt: null };
const ARCHIVED_CATEGORY = {
  slug: "pijamas",
  archivedAt: new Date("2026-12-18T00:00:00.000Z"),
};
const PRODUCT = {
  slug: "conjunto-encaje-rosa",
  updatedAt: new Date("2026-01-02T03:04:05.000Z"),
};

/**
 * The static storefront pages that exist and are indexable (T17, S18): home,
 * then the informational pages, then the legal pages the footer links.
 */
const STATIC_PATHS = [
  "/",
  "/quienes-somos",
  "/envios-y-cambios",
  "/terminos",
  "/privacidad",
  "/arrepentimiento",
] as const;

const STATIC_URLS = [
  "https://tienda.example/",
  "https://tienda.example/quienes-somos",
  "https://tienda.example/envios-y-cambios",
  "https://tienda.example/terminos",
  "https://tienda.example/privacidad",
  "https://tienda.example/arrepentimiento",
];

function urls(entries: ReturnType<typeof buildSitemapEntries>): string[] {
  return entries.map((entry) => entry.url);
}

describe("buildSitemapEntries", () => {
  it("lists every static storefront path exactly once as an absolute URL under the base (S18)", () => {
    const entries = buildSitemapEntries({ baseUrl: BASE_URL, products: [], categories: [] });
    const result = urls(entries);

    expect(SITEMAP_STATIC_PATHS).toEqual([...STATIC_PATHS]);
    expect(result).toEqual(STATIC_URLS);
    for (const path of SITEMAP_STATIC_PATHS) {
      const absolute = path === "/" ? `${BASE_URL}/` : `${BASE_URL}${path}`;
      expect(result.filter((url) => url === absolute)).toHaveLength(1);
    }
  });

  it("includes an active category and excludes an archived one (S18/S1)", () => {
    const entries = buildSitemapEntries({
      baseUrl: BASE_URL,
      products: [],
      categories: [ACTIVE_CATEGORY, ARCHIVED_CATEGORY],
    });

    expect(urls(entries)).toContain("https://tienda.example/categoria/corpinos");
    expect(urls(entries)).not.toContain("https://tienda.example/categoria/pijamas");
  });

  it("maps a product to its page and carries the row timestamp as lastModified (S18)", () => {
    const entries = buildSitemapEntries({
      baseUrl: BASE_URL,
      products: [PRODUCT],
      categories: [],
    });

    expect(entries).toContainEqual({
      url: "https://tienda.example/producto/conjunto-encaje-rosa",
      lastModified: PRODUCT.updatedAt,
    });
  });

  it("omits lastModified for a row that has no timestamp (S18)", () => {
    const entries = buildSitemapEntries({
      baseUrl: BASE_URL,
      products: [{ slug: "sin-fecha" }],
      categories: [{ slug: "sin-fecha" }],
    });

    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry).not.toHaveProperty("lastModified");
    }
  });

  it("builds absolute URLs under the configured base and never a forbidden path (S18)", () => {
    const entries = buildSitemapEntries({
      baseUrl: BASE_URL,
      products: [PRODUCT],
      categories: [ACTIVE_CATEGORY, ARCHIVED_CATEGORY],
    });

    const result = urls(entries);
    for (const url of result) {
      expect(url.startsWith(`${BASE_URL}/`)).toBe(true);
    }
    for (const forbidden of ["/admin", "/carrito", "/checkout", "/pedido"]) {
      expect(result.some((url) => new URL(url).pathname.startsWith(forbidden))).toBe(false);
    }
  });
});

describe("siteBaseUrl", () => {
  it("uses the configured SITE_URL and strips a trailing slash (S18)", () => {
    expect(siteBaseUrl({ SITE_URL: "https://tienda.example/" })).toBe("https://tienda.example");
  });

  it("falls back to the local development URL when nothing is configured (S18)", () => {
    expect(siteBaseUrl({})).toBe("http://localhost:3000");
  });

  it("refuses to build a deployment URL without SITE_URL (S18)", () => {
    expect(() => siteBaseUrl({ VERCEL: "1" })).toThrow(/SITE_URL/);
  });
});
