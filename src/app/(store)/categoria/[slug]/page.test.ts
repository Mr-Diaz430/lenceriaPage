import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Storefront category page resolution order (T5, S1, S2), through its public
 * behaviour only. The test mocks `next/navigation` and the page's data seams so
 * a silently weakened redirect (a temporary 307 via `redirect` instead of the
 * permanent `permanentRedirect`) or a hidden archived category fails here.
 *
 * S2 — a renamed category's old slug must answer a PERMANENT redirect to the
 * current one, and a slug nobody ever owned must 404.
 * S1/L5 — an archived category keeps serving its own page; archiving removes it
 * from the listings, it is not a 404.
 */

const navigation = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`);
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

const store = vi.hoisted(() => ({ resolve: vi.fn() }));

vi.mock("next/navigation", () => navigation);

vi.mock("@/db", () => ({ getDb: () => ({}) }));

vi.mock("@/lib/categories", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/categories")>()),
  createCategoryStore: () => store,
}));

vi.mock("@/lib/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/catalog")>()),
  listProducts: vi.fn().mockResolvedValue([]),
  listAvailableSizes: vi.fn().mockResolvedValue([]),
}));

import CategoryPage, { generateMetadata } from "./page";

const CATEGORY = {
  id: 2,
  slug: "corpinos",
  name: "Corpiños",
  position: 1,
  archivedAt: null,
};

const ARCHIVED_CATEGORY = {
  id: 3,
  slug: "pijamas",
  name: "Pijamas",
  position: 2,
  archivedAt: new Date("2026-12-18T00:00:00.000Z"),
};

function render(slug: string) {
  return CategoryPage({
    params: Promise.resolve({ slug }),
    searchParams: Promise.resolve({}),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("categoria/[slug] page", () => {
  it("answers a renamed slug with a permanent redirect to the current slug (S2)", async () => {
    store.resolve.mockResolvedValue({
      kind: "redirect",
      category: CATEGORY,
      toSlug: "corpinos-nuevos",
    });

    await expect(render("corpinos-viejos")).rejects.toThrow(
      "NEXT_PERMANENT_REDIRECT:/categoria/corpinos-nuevos",
    );

    expect(navigation.permanentRedirect).toHaveBeenCalledTimes(1);
    expect(navigation.permanentRedirect).toHaveBeenCalledWith("/categoria/corpinos-nuevos");
    expect(navigation.redirect).not.toHaveBeenCalled();
    expect(navigation.notFound).not.toHaveBeenCalled();
  });

  it("answers a slug nobody ever owned with not-found (S2)", async () => {
    store.resolve.mockResolvedValue({ kind: "missing" });

    await expect(render("nunca-existio")).rejects.toThrow("NEXT_NOT_FOUND");

    expect(navigation.notFound).toHaveBeenCalledTimes(1);
    expect(navigation.permanentRedirect).not.toHaveBeenCalled();
    expect(navigation.redirect).not.toHaveBeenCalled();
  });

  it("renders an archived category instead of hiding it or 404ing (S1)", async () => {
    store.resolve.mockResolvedValue({ kind: "current", category: ARCHIVED_CATEGORY });

    const html = renderToStaticMarkup(await render("pijamas"));

    expect(html).toContain("Pijamas");
    expect(navigation.notFound).not.toHaveBeenCalled();
    expect(navigation.permanentRedirect).not.toHaveBeenCalled();
    expect(navigation.redirect).not.toHaveBeenCalled();
  });

  it("keeps an archived category page out of the index while still serving it (L5/S1)", async () => {
    store.resolve.mockResolvedValue({ kind: "current", category: ARCHIVED_CATEGORY });

    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "pijamas" }),
      searchParams: Promise.resolve({}),
    });

    expect(metadata.title).toBe("Pijamas");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("leaves an active category's metadata without a robots signal (L5/S1)", async () => {
    store.resolve.mockResolvedValue({ kind: "current", category: CATEGORY });

    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "corpinos" }),
      searchParams: Promise.resolve({}),
    });

    expect(metadata.title).toBe("Corpiños");
    expect("robots" in metadata).toBe(false);
  });
});
