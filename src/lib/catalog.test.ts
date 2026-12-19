import { count, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb, type Database } from "@/db";
import { products } from "@/db/schema";
import {
  getProductBySlug,
  listCategories,
  listProducts,
  listStorefrontCategories,
  searchProducts,
} from "@/lib/catalog";
import { createCategoryStore } from "@/lib/categories";

/**
 * Integration checks for the storefront's category behaviour (T5, S1, S2).
 *
 * S1 — an archived category is unlisted from the storefront (the header nav, the
 * footer and the home page all read `listStorefrontCategories`) while it and its
 * products stay stored and public: the products remain in the catalogue, the
 * search results and their own page, and the panel keeps listing the category so
 * the owner can unarchive it.
 *
 * S2 — a renamed category's old slug answers a permanent redirect to the current
 * one, its current slug still serves after archiving, and a slug nobody ever
 * owned resolves to nothing.
 *
 * The dev database is shared with the other integration files, so every test runs
 * inside one REPEATABLE READ transaction that is always rolled back: its scratch
 * rows are never committed and never visible to another file.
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

/** Thrown to roll the test transaction back; never escapes `rolledBack`. */
const ROLLBACK = Symbol("rollback");

/**
 * Runs `fn` against one transaction that is rolled back at the end, at
 * REPEATABLE READ so the counts do not move while another file commits. The pool
 * holds a single connection while the transaction is open, so everything inside
 * `fn` must use the handle it receives (never `getDb()` directly).
 */
async function rolledBack<T>(fn: (db: Database) => Promise<T>): Promise<T> {
  let result!: T;
  try {
    await getDb().transaction(
      async (tx) => {
        result = await fn(tx as unknown as Database);
        throw ROLLBACK;
      },
      { isolationLevel: "repeatable read" },
    );
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  return result;
}

function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

async function createCategory(db: Database, name: string, slug: string): Promise<number> {
  const result = await createCategoryStore(db).create({ name, slug });
  expect(result.ok, `la categoría de prueba ${slug} debería crearse`).toBe(true);
  if (!result.ok) throw new Error(`No se pudo crear la categoría de prueba: ${slug}`);
  return result.id;
}

async function createProduct(
  db: Database,
  categoryId: number,
  name: string,
): Promise<string> {
  const slug = uniqueSlug("prod-tienda");
  await db.insert(products).values({
    slug,
    name,
    categoryId,
    priceCents: 1_000_000,
    status: "active",
  });
  return slug;
}

afterAll(async () => {
  await closeDb();
});

describe.skipIf(!databaseReady)("storefront category behaviour", () => {
  it("keeps an archived category out of the storefront listing but not the panel one", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const slug = uniqueSlug("cat-tienda");
      const id = await createCategory(db, "De la tienda", slug);

      // Live, the category shows in both the storefront and the panel listings.
      expect((await listStorefrontCategories(db)).some((row) => row.id === id)).toBe(true);
      expect((await listCategories(db)).some((row) => row.id === id)).toBe(true);

      await store.archive(id);

      // S1: gone from the storefront list, still reachable in the panel.
      expect((await listStorefrontCategories(db)).some((row) => row.id === id)).toBe(false);
      expect((await listCategories(db)).some((row) => row.id === id)).toBe(true);
    });
  });

  it("keeps an archived category's products public in the catalogue, the search results and the product page", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const categorySlugValue = uniqueSlug("cat-oculta");
      const id = await createCategory(db, "Oculta del listado", categorySlugValue);
      const term = uniqueSlug("buscame").replace(/-/g, "");
      const productSlug = await createProduct(db, id, `Producto ${term}`);

      await store.archive(id);

      // S1: the category leaves the listings, but its products do not.
      expect((await listStorefrontCategories(db)).some((row) => row.id === id)).toBe(false);
      expect((await listProducts({}, db)).some((row) => row.slug === productSlug)).toBe(true);
      expect(
        (await listProducts({ categoryId: id }, db)).some((row) => row.slug === productSlug),
      ).toBe(true);

      // L5: the archived category's label stays on its products.
      const [summary] = (await listProducts({ categoryId: id }, db)).filter(
        (row) => row.slug === productSlug,
      );
      expect(summary.categoryName).toBe("Oculta del listado");
      expect(summary.categorySlug).toBe(categorySlugValue);

      expect((await searchProducts(term, db)).some((row) => row.slug === productSlug)).toBe(true);
      expect(await getProductBySlug(productSlug, db)).not.toBeNull();

      // Nothing was deleted: the product still points at its archived category.
      const [stored] = await db
        .select({ value: count(products.id) })
        .from(products)
        .where(eq(products.categoryId, id));
      expect(Number(stored.value)).toBe(1);
    });
  });

  it("permanently redirects a renamed slug, serves the current and archived slug, and misses an unknown one", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const oldSlug = uniqueSlug("cat-vieja");
      const newSlug = uniqueSlug("cat-nueva");
      const id = await createCategory(db, "Categoría", oldSlug);

      const renamed = await store.rename(id, { name: "Categoría", slug: newSlug });
      expect(renamed.ok).toBe(true);

      // S2: the old link is a permanent redirect, never a guess.
      const redirected = await store.resolve(oldSlug);
      expect(redirected.kind).toBe("redirect");
      if (redirected.kind === "redirect") {
        expect(redirected.toSlug).toBe(newSlug);
        expect(redirected.category.id).toBe(id);
      }

      const current = await store.resolve(newSlug);
      expect(current.kind).toBe("current");
      if (current.kind === "current") expect(current.category.id).toBe(id);

      // A slug nobody ever owned is not found.
      expect((await store.resolve(uniqueSlug("cat-nunca"))).kind).toBe("missing");

      // An archived category keeps serving on its current slug.
      await store.archive(id);
      const archived = await store.resolve(newSlug);
      expect(archived.kind).toBe("current");
      if (archived.kind === "current") {
        expect(archived.category.id).toBe(id);
        expect(archived.category.archivedAt).not.toBeNull();
      }
    });
  });
});
