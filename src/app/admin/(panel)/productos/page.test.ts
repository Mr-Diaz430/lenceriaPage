import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminProductListItem } from "@/lib/admin-products";

/**
 * Productos view (T1, S1-S3, S6, S7). The harness is the repo's existing
 * server-render seam (`renderToStaticMarkup` in a node environment, as in
 * `categoria/[slug]/page.test.ts`); there is no DOM renderer or testing-library
 * dependency, so the tests pin the observable markup the panel renders: the
 * filter form's public contract (method, field names, labels, options,
 * defaults) and the product table's columns, links and status chips.
 */

const store = vi.hoisted(() => ({ list: vi.fn() }));
const catalog = vi.hoisted(() => ({ listCategories: vi.fn() }));

vi.mock("@/db", () => ({ getDb: () => ({}) }));

vi.mock("@/lib/admin-products", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-products")>()),
  createAdminProductStore: () => store,
}));

vi.mock("@/lib/catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/catalog")>()),
  listCategories: catalog.listCategories,
}));

import ProductosPage from "./page";
import { ProductList } from "@/components/admin/ProductList";

const ITEMS: AdminProductListItem[] = [
  {
    id: 7,
    slug: "corpino-encaje",
    name: "Corpiño de encaje",
    categoryName: "Corpiños",
    priceCents: 1_250_000,
    status: "active",
    stockUnits: 3,
    photo: null,
  },
  {
    id: 8,
    slug: "bombacha-algodon",
    name: "Bombacha de algodón",
    categoryName: "Bombachas",
    priceCents: 450_000,
    status: "draft",
    stockUnits: 0,
    photo: null,
  },
  {
    id: 9,
    slug: "pijama-satin",
    name: "Pijama de satén",
    categoryName: "Pijamas",
    priceCents: 980_000,
    status: "archived",
    stockUnits: 4,
    photo: null,
  },
];

const PHOTO_URL = "https://res.cloudinary.com/demo/image/upload/v1/productos/corpino-encaje.jpg";

const ITEM_WITH_PHOTO: AdminProductListItem = {
  ...ITEMS[0],
  photo: { url: PHOTO_URL, alt: "Corpiño de encaje negro" },
};

const CATEGORIES = [
  { id: 1, slug: "corpinos", name: "Corpiños", position: 0, archivedAt: null, productCount: 1 },
  { id: 2, slug: "pijamas", name: "Pijamas", position: 1, archivedAt: null, productCount: 1 },
];

function renderPage(searchParams: Record<string, string> = {}) {
  return ProductosPage({ searchParams: Promise.resolve(searchParams) });
}

beforeEach(() => {
  vi.clearAllMocks();
  store.list.mockResolvedValue(ITEMS);
  catalog.listCategories.mockResolvedValue(CATEGORIES);
});

describe("ProductList table (S3)", () => {
  it("renders a semantic table with the required columns", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    expect(html).toContain("<table");
    for (const header of ["Producto", "Precio", "Stock", "Estado", "Acción"]) {
      expect(html, header).toContain(header);
    }
  });

  it("links every row to its editor and shows the same price and stock text", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    for (const item of ITEMS) {
      expect(html, item.name).toContain(`/admin/productos/${item.id}`);
      expect(html, item.name).toContain(item.name);
      expect(html, item.name).toContain(item.categoryName);
    }
    expect(html).toContain("$12.500");
    expect(html).toContain("$4.500");
    expect(html).toContain("$9.800");
  });

  it("renders the stock column as a bare number, never the talles phrase (S9)", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    // The list only reads the numeric stock field; the talles phrase is never
    // rendered any more (S9/S13).
    expect(html).toContain(">3<");
    expect(html).toContain(">4<");
    expect(html).not.toContain("talles con stock");
    expect(html).not.toContain("Sin talles cargados");
  });

  it('says "Sin stock" when no units are available (S9)', () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    expect(html).toContain("Sin stock");
  });

  it("widens the desktop table past the panel column from lg, leaving the phone list alone (S8)", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    // The shell centers itself on the panel column and grows past it from lg.
    expect(html).toContain("lg:relative lg:left-1/2 lg:-translate-x-1/2");
    expect(html).toContain("lg:w-[min(calc(100vw-4rem),64rem)]");
    // The breakout sits on the desktop shell only; the phone list keeps its own.
    expect(html).toContain("sm:block lg:relative");
    // Fixed layout at lg is what makes the name/category cells truncate.
    expect(html).toContain("lg:table-fixed");
  });

  it("shows a badge for published, draft and archived products", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    expect(html).toContain("Publicado");
    expect(html).toContain("Borrador");
    expect(html).toContain("Archivado");
  });

  it("shows the product's first photo, sized for the 48px slot (S14)", () => {
    const html = renderToStaticMarkup(ProductList({ items: [ITEM_WITH_PHOTO] }));

    expect(html).toContain("<img");
    // next/image serves the remote URL through its optimizer, hence the encoded
    // form; the stored alt and the 48px slot size must reach the img.
    expect(html).toContain(encodeURIComponent(PHOTO_URL));
    expect(html).toContain('alt="Corpiño de encaje negro"');
    expect(html).toContain('sizes="48px"');
    // BagIcon's outline path is the placeholder mark and is gone with a photo.
    expect(html).not.toContain("M6 8h12");
  });

  it("falls back to the product name when the stored photo has no alt (S14)", () => {
    const item: AdminProductListItem = { ...ITEM_WITH_PHOTO, photo: { url: PHOTO_URL, alt: "" } };
    const html = renderToStaticMarkup(ProductList({ items: [item] }));

    expect(html).toContain(`alt="${item.name}"`);
  });

  it("keeps the neutral placeholder look while the list item carries no photo (S14)", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    expect(html).not.toContain("<img");
    // BagIcon's outline path is the existing placeholder mark.
    expect(html).toContain("M6 8h12");
  });

  it("renders the phone list as one shell of borderless rows, not a card stack (S7)", () => {
    const html = renderToStaticMarkup(ProductList({ items: ITEMS }));

    // Only the phone shell and the desktop table shell carry the card shadow; a
    // per-product card would add one more shadow per row.
    expect(html.match(/shadow-soft/g)?.length ?? 0).toBe(2);
    expect(html).toContain("divide-y");
  });
});

describe("Productos page (S1, S2, S6, S7)", () => {
  it("keeps the compact header with its title, create button and helper text (S1)", async () => {
    const html = renderToStaticMarkup(await renderPage());

    expect(html).toContain("Productos");
    expect(html).toContain("Cargar producto");
    expect(html).toContain('href="/admin/productos/nuevo"');
    expect(html).toContain("Buscá un producto o filtrá la lista.");
  });

  it("keeps the same GET filter form names, labels and option labels (S2/S6)", async () => {
    const html = renderToStaticMarkup(await renderPage());

    expect(html).toContain('method="get"');
    expect(html).toContain('name="q"');
    expect(html).toContain('name="categoria"');
    expect(html).toContain('name="estado"');
    expect(html).toContain("Buscar por nombre");
    expect(html).toContain("Filtrar por categoría");
    expect(html).toContain("Filtrar por estado");
    for (const label of [
      "Todas las categorías",
      "Todos",
      "Publicados",
      "Borradores",
      "Archivados",
    ]) {
      expect(html, label).toContain(label);
    }
    expect(html).toContain(">Buscar<");
  });

  it("keeps the selected filter values and the Limpiar link when filters are active (S2/S6)", async () => {
    const html = renderToStaticMarkup(
      await renderPage({ q: "corpino", categoria: "2", estado: "draft" }),
    );

    expect(html).toMatch(/<input[^>]*name="q"[^>]*value="corpino"/);
    expect(html).toMatch(/<option[^>]*value="2"[^>]*selected/);
    expect(html).toMatch(/<option[^>]*value="draft"[^>]*selected/);
    expect(html).toContain("Limpiar");
    expect(html).toContain('href="/admin/productos"');
  });

  it("hides Limpiar while no filter is active (S6)", async () => {
    const html = renderToStaticMarkup(await renderPage());

    expect(html).not.toContain("Limpiar");
  });

  it("parses the same filters for the store and ignores an unknown status (S6)", async () => {
    await renderPage({ q: "  corpino  ", categoria: "2", estado: "draft" });
    expect(store.list).toHaveBeenCalledWith({
      search: "corpino",
      categoryId: 2,
      status: "draft",
    });

    await renderPage({ categoria: "no-es-un-id", estado: "inventado" });
    expect(store.list).toHaveBeenLastCalledWith({
      search: "",
      categoryId: undefined,
      status: undefined,
    });
  });

  it("keeps the empty state linked to the create form (S6)", async () => {
    store.list.mockResolvedValue([]);
    const html = renderToStaticMarkup(await renderPage());

    expect(html).toContain("Todavía no cargaste productos");
    expect(html).toContain('href="/admin/productos/nuevo"');
  });
});
