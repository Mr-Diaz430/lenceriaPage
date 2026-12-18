import { count, eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { categories, categorySlugs, products } from "@/db/schema";
import { createCategoryStore, type CategoryStore } from "@/lib/categories";

/**
 * Integration checks against the development database (T3, S1, S2). Every change
 * is driven through the category store, and the effects the storefront depends on
 * (`list`, `resolve`) are observed through it too: a rename leaves a 301 behind,
 * a claimed slug is refused, archiving hides a category without touching its
 * products, and a reorder sticks.
 *
 * A scratch category is created per test and removed afterwards, so the seed
 * categories (conjuntos, corpiños, bombachas, pijamas) are never altered.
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
const createdCategoryIds: number[] = [];
const createdProductIds: number[] = [];

function uniqueSlug(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

/** Row totals, so a rejected write can be proven to have changed nothing. */
async function storedCounts(): Promise<{ categories: number; slugs: number }> {
  const db = getDb();
  const [categoryRow] = await db.select({ value: count(categories.id) }).from(categories);
  const [slugRow] = await db.select({ value: count(categorySlugs.id) }).from(categorySlugs);
  return { categories: categoryRow.value, slugs: slugRow.value };
}

async function createCategory(store: CategoryStore, name: string, slug: string) {
  const result = await store.create({ name, slug });
  expect(result.ok, `la categoría de prueba ${slug} debería crearse`).toBe(true);
  if (!result.ok) throw new Error(`No se pudo crear la categoría de prueba: ${slug}`);
  createdCategoryIds.push(result.id);
  return result;
}

afterAll(async () => {
  if (createdProductIds.length > 0) {
    await getDb().delete(products).where(inArray(products.id, createdProductIds));
  }
  if (createdCategoryIds.length > 0) {
    // `category_slugs` goes with the category through its foreign key.
    await getDb().delete(categories).where(inArray(categories.id, createdCategoryIds));
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("categories against the database", () => {
  it("renames a category, records the old slug and redirects it to the current one", async () => {
    const store = createCategoryStore(getDb());
    const oldSlug = uniqueSlug("cat-vieja");
    const newSlug = uniqueSlug("cat-nueva");
    const { id } = await createCategory(store, "Categoría vieja", oldSlug);

    const renamed = await store.rename(id, { name: "Categoría nueva", slug: newSlug });
    expect(renamed.ok).toBe(true);

    // The replaced slug is recorded for the redirect...
    const history = await getDb()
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

  it("rejects a slug claimed by a current or historical row without touching stored data", async () => {
    const store = createCategoryStore(getDb());
    const claimed = uniqueSlug("cat-tomada");
    const moved = uniqueSlug("cat-movida");
    const later = uniqueSlug("cat-despues");
    const { id: ownerId } = await createCategory(store, "Dueña", claimed);
    const { id: otherId } = await createCategory(store, "Otra", moved);

    // A second create cannot take a slug another category already holds.
    const beforeWrites = await storedCounts();
    const duplicate = await store.create({ name: "Duplicada", slug: claimed });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.errors.slug).toBeTruthy();
    expect(await storedCounts()).toEqual(beforeWrites);

    // Renaming onto that slug is rejected too, and changes nothing.
    const intoCurrent = await store.rename(otherId, { name: "Otra", slug: claimed });
    expect(intoCurrent.ok).toBe(false);
    if (!intoCurrent.ok) expect(intoCurrent.errors.slug).toBeTruthy();
    expect(await storedCounts()).toEqual(beforeWrites);

    // Move the owner away: the old slug now lives in history, next to the same ids.
    const movedAway = await store.rename(ownerId, { name: "Dueña", slug: later });
    expect(movedAway.ok).toBe(true);
    const afterMove = await storedCounts();
    expect(afterMove.categories).toBe(beforeWrites.categories);
    expect(afterMove.slugs).toBe(beforeWrites.slugs + 1);

    // A new category cannot recycle that historical slug...
    const reuseHistory = await store.create({ name: "Reciclada", slug: claimed });
    expect(reuseHistory.ok).toBe(false);
    expect(await storedCounts()).toEqual(afterMove);

    // ...and the owner cannot move back onto its own old slug either.
    const back = await store.rename(ownerId, { name: "Dueña", slug: claimed });
    expect(back.ok).toBe(false);
    expect(await storedCounts()).toEqual(afterMove);

    // The rejected rename left the current slug exactly where it was.
    const resolution = await store.resolve(later);
    expect(resolution.kind).toBe("current");
    if (resolution.kind === "current") expect(resolution.category.id).toBe(ownerId);
  });

  it("hides an archived category from the default list while keeping its products' category, then restores it", async () => {
    const store = createCategoryStore(getDb());
    const slug = uniqueSlug("cat-archivo");
    const { id } = await createCategory(store, "Para archivar", slug);

    const [product] = await getDb()
      .insert(products)
      .values({
        slug: uniqueSlug("prod-archivo"),
        name: "Producto de la categoría archivada",
        categoryId: id,
        priceCents: 1_000_000,
        status: "active",
      })
      .returning({ id: products.id });
    createdProductIds.push(product.id);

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
    const [savedProduct] = await getDb()
      .select({ categoryId: products.categoryId })
      .from(products)
      .where(eq(products.id, product.id));
    expect(savedProduct.categoryId).toBe(id);

    await store.unarchive(id);

    const restored = await store.list();
    const restoredRow = restored.find((row) => row.id === id);
    expect(restoredRow).toBeTruthy();
    expect(restoredRow?.archivedAt).toBeNull();
  });

  it("persists a new order through position", async () => {
    const store = createCategoryStore(getDb());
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
