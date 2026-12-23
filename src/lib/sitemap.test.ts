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

  // T27: the base URL is normalized once, in `siteBaseUrl`. A configured value
  // with trailing slashes must still produce clean absolute URLs.
  it("builds clean absolute URLs from a normalized configured base (T27, S18)", () => {
    const baseUrl = siteBaseUrl({ SITE_URL: "https://tienda.example///" });
    const entries = buildSitemapEntries({
      baseUrl,
      products: [PRODUCT],
      categories: [ACTIVE_CATEGORY],
    });
    const result = urls(entries);

    expect(result).toContain(
      "https://tienda.example/producto/conjunto-encaje-rosa",
    );
    expect(result).toContain("https://tienda.example/categoria/corpinos");
    for (const url of result) {
      expect(url.replace(/^https:\/\//, "")).not.toContain("//");
    }
  });

  // T28: the storefront catalog query has no ORDER BY, so entries must be sorted
  // here. The same rows in any input order produce byte-identical output.
  it("orders entries deterministically for byte-stable responses (T28, S18)", () => {
    const categories = [
      { slug: "zeta", archivedAt: null },
      { slug: "alfa", archivedAt: null },
    ];
    const products = [
      { slug: "producto-z", updatedAt: new Date("2026-01-03T00:00:00.000Z") },
      { slug: "producto-a", updatedAt: new Date("2026-01-01T00:00:00.000Z") },
    ];

    const first = buildSitemapEntries({
      baseUrl: BASE_URL,
      products,
      categories,
    });
    const second = buildSitemapEntries({
      baseUrl: BASE_URL,
      products: [...products].reverse(),
      categories: [...categories].reverse(),
    });

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(urls(first)).toEqual([
      ...STATIC_URLS,
      "https://tienda.example/categoria/alfa",
      "https://tienda.example/categoria/zeta",
      "https://tienda.example/producto/producto-a",
      "https://tienda.example/producto/producto-z",
    ]);
  });
});

describe("siteBaseUrl", () => {
  it("uses the configured SITE_URL and normalizes trailing slashes (S18)", () => {
    expect(siteBaseUrl({ SITE_URL: "https://tienda.example/" })).toBe("https://tienda.example");
    expect(siteBaseUrl({ SITE_URL: "https://tienda.example///" })).toBe(
      "https://tienda.example",
    );
  });

  it("falls back to the local development URL only while developing locally (T24, S18)", () => {
    expect(siteBaseUrl({ NODE_ENV: "development" })).toBe(
      "http://localhost:3000",
    );
  });

  // T24: the fallback is gone outside local development. A self-hosted
  // production runtime (NODE_ENV=production, no VERCEL) and a Vercel deploy both
  // fail loudly instead of emitting http://localhost:3000 into a sitemap or
  // robots file.
  it("refuses to build a base URL without SITE_URL outside local development (T24, S18)", () => {
    expect(() => siteBaseUrl({ NODE_ENV: "production" })).toThrow(/SITE_URL/);
    expect(() => siteBaseUrl({ VERCEL: "1" })).toThrow(/SITE_URL/);
    expect(() => siteBaseUrl({ NODE_ENV: "production", VERCEL: "1" })).toThrow(
      /SITE_URL/,
    );
    expect(() => siteBaseUrl({})).toThrow(/SITE_URL/);
  });
});
