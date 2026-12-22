import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminCategoryListItem } from "@/lib/admin-categories";

/**
 * Categorías view (T2, S4, S5, S6, S7). The harness is the repo's existing
 * server-render seam (`renderToStaticMarkup` in a node environment, as in the
 * productos page test): there is no DOM renderer, so the tests pin the
 * observable markup the panel renders — the compact header with its create
 * button, the "Orden de la tienda" table columns/links/status chips, and the
 * preserved reorder and archive wiring. The server actions are mocked because
 * the row and form only expose them through form markup.
 */

const store = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("@/db", () => ({ getDb: () => ({}) }));

vi.mock("@/lib/admin-categories", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-categories")>()),
  createAdminCategoryStore: () => store,
}));

vi.mock("@/app/actions/admin-categories", () => ({
  createCategoryAction: vi.fn(),
  renameCategoryAction: vi.fn(),
  moveCategoryAction: vi.fn(),
  archiveCategoryAction: vi.fn(),
  unarchiveCategoryAction: vi.fn(),
}));

import CategoriasPage from "./page";
import { CategoryList } from "@/components/admin/CategoryList";

const ITEMS: AdminCategoryListItem[] = [
  {
    id: 1,
    slug: "corpinos",
    name: "Corpiños",
    position: 1,
    archivedAt: null,
    productCount: 3,
  },
  {
    id: 2,
    slug: "pijamas",
    name: "Pijamas",
    position: 2,
    archivedAt: new Date("2026-12-18T00:00:00.000Z"),
    productCount: 0,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  store.list.mockResolvedValue(ITEMS);
});

describe("CategoryList table (S5)", () => {
  it("renders one semantic table row per category with the required columns", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    expect(html).toContain("<table");
    for (const header of ["Orden", "Categoría", "Productos", "Estado", "Acciones"]) {
      expect(html, header).toContain(header);
    }
    // One row per category, plus the header row.
    expect((html.match(/<tr/g) ?? []).length).toBe(ITEMS.length + 1);
  });

  it("shows each name, its storefront link and its product count", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    expect(html).toContain("Corpiños");
    expect(html).toContain('href="/categoria/corpinos"');
    expect(html).toContain("3 productos");
    expect(html).toContain("Pijamas");
    expect(html).toContain('href="/categoria/pijamas"');
    expect(html).toContain("0 productos");
  });

  it("shows the visible and archived badges (S5/S6)", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    expect(html).toContain("Visible");
    expect(html).toContain("Archivada");
  });

  it("keeps the reorder wiring and boundary rules in the same order semantics (S5/S6)", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    expect(html).toMatch(/name="direction"[^>]*value="up"/);
    expect(html).toMatch(/name="direction"[^>]*value="down"/);
    expect(html).toMatch(/name="categoryId"[^>]*value="1"/);
    expect(html).toContain('aria-label="Subir Corpiños"');
    expect(html).toContain('aria-label="Bajar Corpiños"');
    // First item cannot move up, last item cannot move down.
    expect(html).toMatch(/<button[^>]*disabled[^>]*aria-label="Subir Corpiños"/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*aria-label="Bajar Pijamas"/);
  });

  it("keeps the edit, archive and unarchive controls (S5/S6)", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    expect(html).toContain('aria-label="Editar Corpiños"');
    expect(html).toContain('aria-label="Editar Pijamas"');
    // The visible category offers Archivar; the archived one offers Mostrar.
    expect(html).toContain("Archivar");
    expect(html).toContain("Mostrar");
  });

  it("widens the store-order table past the panel column from lg (S8)", () => {
    const html = renderToStaticMarkup(CategoryList({ items: ITEMS }));

    // The shell centers itself on the panel column and grows past it from lg.
    expect(html).toContain("lg:relative lg:left-1/2 lg:-translate-x-1/2");
    expect(html).toContain("lg:w-[min(calc(100vw-4rem),64rem)]");
    // Fixed layout at lg is what makes the category cell truncate instead of
    // pushing the row wider than its container.
    expect(html).toContain("lg:table-fixed");
  });
});

describe("Categorías page (S4, S6, S7)", () => {
  it("keeps the title and adds the create button in the header (S4)", async () => {
    const html = renderToStaticMarkup(await CategoriasPage());

    expect(html).toContain("Tus categorías");
    expect(html).toContain("+ Agregar categoría");
  });

  it("takes the create block out of the page flow (S4)", async () => {
    const html = renderToStaticMarkup(await CategoriasPage());

    // The modal is closed, so neither the old block nor its fields render.
    expect(html).not.toContain('id="new-category-name"');
    expect(html).not.toContain('id="new-category-slug"');
  });

  it("keeps the store order section and the table (S5)", async () => {
    const html = renderToStaticMarkup(await CategoriasPage());

    expect(html).toContain("Orden de la tienda");
    expect(html).toContain("<table");
  });

  it("keeps the empty state pointing at the create button (S6)", async () => {
    store.list.mockResolvedValue([]);
    const html = renderToStaticMarkup(await CategoriasPage());

    expect(html).toContain("Todavía no cargaste categorías");
    expect(html).toContain("+ Agregar categoría");
  });
});
