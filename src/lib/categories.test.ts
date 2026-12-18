import { describe, expect, it } from "vitest";
import { categorySlug, isSlugClaimed, resolveSlug } from "./categories";

/**
 * Pure rules behind the category store (T3, S2), without a database: how a name
 * becomes a slug, which slugs are already claimed, and how a requested slug maps
 * to a category (serve directly vs 301 vs 404).
 */

describe("categorySlug", () => {
  it("builds a readable, accent-free slug from a name", () => {
    expect(categorySlug("Corpiños")).toBe("corpinos");
    expect(categorySlug("  Línea   Nocturna ")).toBe("linea-nocturna");
  });

  it("caps the slug at the column length without a trailing dash", () => {
    const slug = categorySlug("a".repeat(200));
    expect(slug.length).toBeLessThanOrEqual(64);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("isSlugClaimed", () => {
  it("treats a current or a historical slug as claimed", () => {
    const claims = [
      { slug: "conjuntos", categoryId: 1 },
      { slug: "corpinos-viejos", categoryId: 2 },
    ];

    expect(isSlugClaimed("conjuntos", claims)).toBe(true);
    expect(isSlugClaimed("corpinos-viejos", claims)).toBe(true);
    expect(isSlugClaimed("pijamas", claims)).toBe(false);
    expect(isSlugClaimed("conjuntos", [])).toBe(false);
  });

  it("lets the owning category reclaim its slug while still refusing a foreign claim", () => {
    const claims = [
      { slug: "conjuntos", categoryId: 1 },
      { slug: "corpinos", categoryId: 2 },
    ];

    // The same category may take back a slug it once held...
    expect(isSlugClaimed("conjuntos", claims, 1)).toBe(false);
    expect(isSlugClaimed("corpinos", claims, 2)).toBe(false);
    // ...but another category never can, current or historical.
    expect(isSlugClaimed("conjuntos", claims, 2)).toBe(true);
    expect(isSlugClaimed("conjuntos", claims)).toBe(true);
  });
});

describe("resolveSlug", () => {
  it("serves a current slug directly, with no 301", () => {
    expect(
      resolveSlug({
        requested: "conjuntos",
        currentOwner: { categoryId: 1, currentSlug: "conjuntos" },
        historyOwner: null,
      }),
    ).toEqual({ kind: "current", categoryId: 1 });
  });

  it("redirects an old slug to the category's current slug", () => {
    expect(
      resolveSlug({
        requested: "conjuntos-viejos",
        currentOwner: null,
        historyOwner: { categoryId: 1, currentSlug: "conjuntos" },
      }),
    ).toEqual({ kind: "redirect", categoryId: 1, toSlug: "conjuntos" });
  });

  it("keeps a slug that was never used missing, so it can 404", () => {
    expect(
      resolveSlug({ requested: "nunca-existio", currentOwner: null, historyOwner: null }),
    ).toEqual({ kind: "missing" });
  });

  it("lets a current slug win when history disagrees, so the answer never guesses", () => {
    expect(
      resolveSlug({
        requested: "conjuntos",
        currentOwner: { categoryId: 2, currentSlug: "conjuntos" },
        historyOwner: { categoryId: 1, currentSlug: "conjuntos-nuevos" },
      }),
    ).toEqual({ kind: "current", categoryId: 2 });
  });

  it("does not redirect when the historical slug already is the current one", () => {
    expect(
      resolveSlug({
        requested: "conjuntos",
        currentOwner: null,
        historyOwner: { categoryId: 1, currentSlug: "conjuntos" },
      }),
    ).toEqual({ kind: "current", categoryId: 1 });
  });
});
