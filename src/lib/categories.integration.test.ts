import { count, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb, type Database } from "@/db";
import { categories, categorySlugs, products } from "@/db/schema";
import { createCategoryStore, type CategoryStore } from "@/lib/categories";

/**
 * Integration checks against the development database (T3, S1, S2). Every change
 * is driven through the category store, and the effects the storefront depends on
 * (`list`, `resolve`) are observed through it too: a rename leaves a 301 behind,
 * a claimed slug is refused, archiving hides a category without touching its
 * products, and a reorder sticks.
 *
 * The dev database is shared with the other integration files, so each test runs
 * inside one REPEATABLE READ transaction that is always rolled back: its scratch
 * rows are never committed and never visible to another file, and the global row
 * counts a rejection compares stay inside the same transaction.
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
 * Runs `fn` with raw access to one transaction that is rolled back at the end,
 * at REPEATABLE READ so the counts do not move while another file commits. The
 * pool holds a single connection while the transaction is open, so everything
 * inside `fn` must use the handle it receives (never `getDb()` directly).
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

/** Row totals, so a rejected write can be proven to have changed nothing. */
async function storedCounts(db: Database): Promise<{ categories: number; slugs: number }> {
  const [categoryRow] = await db.select({ value: count(categories.id) }).from(categories);
  const [slugRow] = await db.select({ value: count(categorySlugs.id) }).from(categorySlugs);
  return { categories: categoryRow.value, slugs: slugRow.value };
}

async function createCategory(store: CategoryStore, name: string, slug: string) {
  const result = await store.create({ name, slug });
  expect(result.ok, `la categoría de prueba ${slug} debería crearse`).toBe(true);
  if (!result.ok) throw new Error(`No se pudo crear la categoría de prueba: ${slug}`);
  return result;
}

async function createProduct(db: Database, categoryId: number): Promise<number> {
  const [row] = await db
    .insert(products)
    .values({
      slug: uniqueSlug("prod-archivo"),
      name: "Producto de la categoría archivada",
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

describe.skipIf(!databaseReady)("categories against the database", () => {
  it("renames a category, records the old slug and redirects it to the current one", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const oldSlug = uniqueSlug("cat-vieja");
      const newSlug = uniqueSlug("cat-nueva");
      const { id } = await createCategory(store, "Categoría vieja", oldSlug);

      const renamed = await store.rename(id, { name: "Categoría nueva", slug: newSlug });
      expect(renamed.ok).toBe(true);

      // The replaced slug is recorded for the redirect...
      const history = await db
        .select({ slug: categorySlugs.slug })
        .from(categorySlugs)
        .where(eq(categorySlugs.categoryId, id));
      expect(history.map((row) => row.slug)).toEqual([oldSlug]);

      // ...so the old link points at the current slug with a 301...
      const oldResolution = await store.resolve(oldSlug);
      expect(oldResolution.kind).toBe("redirect");
      if (oldResolution.kind === "redirect") {
        expect(oldResolution.toSlug).toBe(newSlug);
        expect(oldResolution.category.id).toBe(id);
      }

      // ...and the new link serves the category directly.
      const newResolution = await store.resolve(newSlug);
      expect(newResolution.kind).toBe("current");
      if (newResolution.kind === "current") expect(newResolution.category.id).toBe(id);
    });
  });

  it("rejects a slug claimed by a current or historical row without touching stored data", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const claimed = uniqueSlug("cat-tomada");
      const moved = uniqueSlug("cat-movida");
      const later = uniqueSlug("cat-despues");
      const { id: ownerId } = await createCategory(store, "Dueña", claimed);
      const { id: otherId } = await createCategory(store, "Otra", moved);

      // A second create cannot take a slug another category already holds.
      const beforeWrites = await storedCounts(db);
      const duplicate = await store.create({ name: "Duplicada", slug: claimed });
      expect(duplicate.ok).toBe(false);
      if (!duplicate.ok) expect(duplicate.errors.slug).toBeTruthy();
      expect(await storedCounts(db)).toEqual(beforeWrites);

      // Renaming onto that slug is rejected too, and changes nothing.
      const intoCurrent = await store.rename(otherId, { name: "Otra", slug: claimed });
      expect(intoCurrent.ok).toBe(false);
      if (!intoCurrent.ok) expect(intoCurrent.errors.slug).toBeTruthy();
      expect(await storedCounts(db)).toEqual(beforeWrites);

      // Move the owner away: the old slug now lives in history, next to the same ids.
      const movedAway = await store.rename(ownerId, { name: "Dueña", slug: later });
      expect(movedAway.ok).toBe(true);
      const afterMove = await storedCounts(db);
      expect(afterMove.categories).toBe(beforeWrites.categories);
      expect(afterMove.slugs).toBe(beforeWrites.slugs + 1);

      // A new category cannot recycle that historical slug...
      const reuseHistory = await store.create({ name: "Reciclada", slug: claimed });
      expect(reuseHistory.ok).toBe(false);
      expect(await storedCounts(db)).toEqual(afterMove);

      // ...nor can another category rename onto the owner's historical slug.
      const intoHistory = await store.rename(otherId, { name: "Otra", slug: claimed });
      expect(intoHistory.ok).toBe(false);
      if (!intoHistory.ok) expect(intoHistory.errors.slug).toBeTruthy();
      expect(await storedCounts(db)).toEqual(afterMove);

      // The rejected rename left the current slug exactly where it was.
      const resolution = await store.resolve(later);
      expect(resolution.kind).toBe("current");
      if (resolution.kind === "current") expect(resolution.category.id).toBe(ownerId);
    });
  });

  it("lets a category rename back onto its own former slug, moving it out of history", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const firstSlug = uniqueSlug("cat-ida");
      const secondSlug = uniqueSlug("cat-vuelta");
      const { id } = await createCategory(store, "Ida", firstSlug);

      const away = await store.rename(id, { name: "Vuelta", slug: secondSlug });
      expect(away.ok).toBe(true);
      const afterFirstRename = await storedCounts(db);

      // Coming back takes the slug out of history and puts it back as current.
      const back = await store.rename(id, { name: "Ida otra vez", slug: firstSlug });
      expect(back.ok).toBe(true);

      const current = await store.resolve(firstSlug);
      expect(current.kind).toBe("current");
      if (current.kind === "current") expect(current.category.id).toBe(id);

      // The reclaimed slug is gone from history; the replaced one took its place.
      const history = await db
        .select({ slug: categorySlugs.slug })
        .from(categorySlugs)
        .where(eq(categorySlugs.categoryId, id));
      expect(history.map((row) => row.slug)).toEqual([secondSlug]);
      const redirected = await store.resolve(secondSlug);
      expect(redirected.kind).toBe("redirect");
      if (redirected.kind === "redirect") expect(redirected.toSlug).toBe(firstSlug);

      // One history row out, one in: nothing accumulated.
      expect(await storedCounts(db)).toEqual(afterFirstRename);
    });
  });

  it("reports the slug error when a wrapped unique violation aborts the rename transaction", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const ownerSlug = uniqueSlug("cat-duenio");
      const otherSlug = uniqueSlug("cat-otra");
      const { id: ownerId } = await createCategory(store, "Dueña", ownerSlug);
      const { id: otherId } = await createCategory(store, "Otra", otherSlug);

      // Simulates the losing side of a race: another category already stored the
      // owner's current slug as history, so the rename's history insert collides
      // inside the transaction and Drizzle wraps the Postgres error.
      await db.insert(categorySlugs).values({ categoryId: otherId, slug: ownerSlug });

      const beforeWrite = await storedCounts(db);
      const target = uniqueSlug("cat-destino");
      const raced = await store.rename(ownerId, { name: "Dueña", slug: target });

      expect(raced.ok).toBe(false);
      if (!raced.ok) {
        // The wrapped Postgres error is still recognised as a slug clash...
        expect(raced.errors.slug).toBeTruthy();
        // ...not demoted to the generic form error.
        expect(raced.errors.form).toBeUndefined();
      }
      // The aborted transaction left every row exactly as it was.
      expect(await storedCounts(db)).toEqual(beforeWrite);
    });
  });

  it("hides an archived category from the default list while keeping its products' category, then restores it", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const slug = uniqueSlug("cat-archivo");
      const { id } = await createCategory(store, "Para archivar", slug);

      const productId = await createProduct(db, id);

      // Live and visible before archiving.
      const beforeArchive = await store.list();
      const liveRow = beforeArchive.find((row) => row.id === id);
      expect(liveRow).toBeTruthy();
      expect(liveRow?.archivedAt).toBeNull();

      await store.archive(id);

      const archivedList = await store.list();
      expect(archivedList.some((row) => row.id === id)).toBe(false);

      const withArchived = await store.list({ includeArchived: true });
      const archivedRow = withArchived.find((row) => row.id === id);
      expect(archivedRow).toBeTruthy();
      expect(archivedRow?.archivedAt).not.toBeNull();

      // Nothing was deleted: the product still points at its category.
      const [savedProduct] = await db
        .select({ categoryId: products.categoryId })
        .from(products)
        .where(eq(products.id, productId));
      expect(savedProduct.categoryId).toBe(id);

      await store.unarchive(id);

      const restored = await store.list();
      const restoredRow = restored.find((row) => row.id === id);
      expect(restoredRow).toBeTruthy();
      expect(restoredRow?.archivedAt).toBeNull();
    });
  });

  it("persists a new order through position", async () => {
    await rolledBack(async (db) => {
      const store = createCategoryStore(db);
      const first = await createCategory(store, "Primera", uniqueSlug("cat-orden-a"));
      const second = await createCategory(store, "Segunda", uniqueSlug("cat-orden-b"));
      const third = await createCategory(store, "Tercera", uniqueSlug("cat-orden-c"));
      const expectedOrder = [third.id, first.id, second.id];

      await store.reorder(expectedOrder);

      const listed = await store.list({ includeArchived: true });
      const observedOrder = listed
        .map((row) => row.id)
        .filter((rowId) => expectedOrder.includes(rowId));
      expect(observedOrder).toEqual(expectedOrder);
    });
  });
});
