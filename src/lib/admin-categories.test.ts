import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb, type Database } from "@/db";
import { products } from "@/db/schema";
import { createCategoryStore, type CategoryStore } from "@/lib/categories";
import {
  createAdminCategoryStore,
  moveCategoryOrder,
  type AdminCategoryStore,
} from "@/lib/admin-categories";

/**
 * Integration checks for the category panel's store, against the development
 * database (T4, S1, S2). Every effect the owner sees is driven and observed
 * through the panel store: a new category shows up in the list with its product
 * count, a rename changes name and slug, archiving hides it from the public list
 * while its products keep their category, unarchiving restores it, a reorder
 * sticks, and a slug another category owns is refused without changing anything.
 *
 * The dev database is shared with `categories.integration.test.ts`, which asserts
 * exact table row counts, so each test runs inside one transaction that is always
 * rolled back: its rows are never committed and never visible to the other file,
 * and the seeded categories are untouched.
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
 * Runs `fn` with the panel store, the public store and raw access, all bound to
 * one transaction that is rolled back at the end. The pool holds a single
 * connection while the transaction is open, so everything inside `fn` must use
 * the handles it receives (never `getDb()` directly).
 */
async function rolledBack<T>(
  fn: (db: Database, adminStore: AdminCategoryStore, publicStore: CategoryStore) => Promise<T>,
): Promise<T> {
  let result!: T;
  try {
    await getDb().transaction(async (tx) => {
      const db = tx as unknown as Database;
      result = await fn(db, createAdminCategoryStore(db), createCategoryStore(db));
      throw ROLLBACK;
    });
  } catch (error) {
    if (error !== ROLLBACK) throw error;
  }
  return result;
}

function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

async function createCategory(store: AdminCategoryStore, name: string, slug: string) {
  const result = await store.create({ name, slug });
  expect(result.ok, `la categoría de prueba ${slug} debería crearse`).toBe(true);
  if (!result.ok) throw new Error(`No se pudo crear la categoría de prueba: ${slug}`);
  return result;
}

/** A product that holds a category, so the count and the archive rule can be observed. */
async function createProduct(db: Database, categoryId: number): Promise<number> {
  const [row] = await db
    .insert(products)
    .values({
      slug: uniqueSlug("admin-cat-prod"),
      name: "Producto de la categoría",
      categoryId,
      priceCents: 1_000_000,
      status: "active",
    })
    .returning({ id: products.id });
  return row.id;
}

afterAll(async () => {
  await closeDb();
});

describe("moveCategoryOrder", () => {
  it("swaps a category with the neighbour in the asked direction", () => {
    expect(moveCategoryOrder([1, 2, 3], 2, "up")).toEqual([2, 1, 3]);
    expect(moveCategoryOrder([1, 2, 3], 2, "down")).toEqual([1, 3, 2]);
  });

  it("returns null when the move would leave the list or the id is unknown", () => {
    expect(moveCategoryOrder([1, 2, 3], 1, "up")).toBeNull();
    expect(moveCategoryOrder([1, 2, 3], 3, "down")).toBeNull();
    expect(moveCategoryOrder([1, 2, 3], 9, "up")).toBeNull();
  });
});

describe.skipIf(!databaseReady)("admin category store against the database", () => {
  it("creates a category and lists it with its product count", async () => {
    await rolledBack(async (db, store) => {
      const slug = uniqueSlug("admin-cat-nueva");
      const created = await createCategory(store, "Categoría nueva", slug);

      const row = (await store.list()).find((item) => item.id === created.id);
      expect(row?.name).toBe("Categoría nueva");
      expect(row?.slug).toBe(slug);
      expect(row?.archivedAt).toBeNull();
      expect(row?.productCount).toBe(0);

      await createProduct(db, created.id);
      const afterProduct = (await store.list()).find((item) => item.id === created.id);
      expect(afterProduct?.productCount).toBe(1);
    });
  });

  it("renames name and slug, and a slug another category owns is a field error that changes nothing", async () => {
    await rolledBack(async (_db, store) => {
      const created = await createCategory(store, "Antes", uniqueSlug("admin-cat-antes"));
      const other = await createCategory(store, "Otra", uniqueSlug("admin-cat-otra"));

      const newSlug = uniqueSlug("admin-cat-despues");
      const renamed = await store.rename(created.id, { name: "Después", slug: newSlug });
      expect(renamed.ok).toBe(true);

      const row = (await store.list()).find((item) => item.id === created.id);
      expect(row?.name).toBe("Después");
      expect(row?.slug).toBe(newSlug);

      // A slug claimed by another category is reported on the field, not a crash.
      const rejected = await store.rename(created.id, { name: "Después", slug: other.slug });
      expect(rejected.ok).toBe(false);
      if (!rejected.ok) {
        expect(rejected.errors.slug).toBe("Ese enlace ya está en uso. Probá con otro.");
        expect(rejected.errors.form).toBeUndefined();
      }

      const unchanged = (await store.list()).find((item) => item.id === created.id);
      expect(unchanged?.name).toBe("Después");
      expect(unchanged?.slug).toBe(newSlug);
    });
  });

  it("archives without deleting: hidden from the public list, still reachable in the panel, products keep their category, then unarchive restores it", async () => {
    await rolledBack(async (db, store, publicStore) => {
      const created = await createCategory(store, "Para archivar", uniqueSlug("admin-cat-archivo"));
      const productId = await createProduct(db, created.id);

      expect((await publicStore.list()).some((item) => item.id === created.id)).toBe(true);

      await store.archive(created.id);

      // S1: hidden from the public list...
      expect((await publicStore.list()).some((item) => item.id === created.id)).toBe(false);
      // ...but the owner keeps seeing it, archived, with its product count.
      const archived = (await store.list()).find((item) => item.id === created.id);
      expect(archived).toBeTruthy();
      expect(archived?.archivedAt).not.toBeNull();
      expect(archived?.productCount).toBe(1);

      // Nothing was deleted: the product still points at its category.
      const [savedProduct] = await db
        .select({ categoryId: products.categoryId })
        .from(products)
        .where(eq(products.id, productId));
      expect(savedProduct.categoryId).toBe(created.id);

      await store.unarchive(created.id);

      expect((await publicStore.list()).some((item) => item.id === created.id)).toBe(true);
      expect((await store.list()).find((item) => item.id === created.id)?.archivedAt).toBeNull();
    });
  });

  it("persists a new order through position", async () => {
    await rolledBack(async (_db, store) => {
      const first = await createCategory(store, "Primera", uniqueSlug("admin-orden-a"));
      const second = await createCategory(store, "Segunda", uniqueSlug("admin-orden-b"));
      const third = await createCategory(store, "Tercera", uniqueSlug("admin-orden-c"));
      const expectedOrder = [third.id, first.id, second.id];

      await store.reorder(expectedOrder);

      const observed = (await store.list())
        .map((item) => item.id)
        .filter((id) => expectedOrder.includes(id));
      expect(observed).toEqual(expectedOrder);
    });
  });
});
