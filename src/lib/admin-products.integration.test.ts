import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { categories, productImages, products } from "@/db/schema";
import {
  createAdminProductStore,
  findDuplicateVariant,
  validateProductWrite,
  type ProductWriteInput,
} from "@/lib/admin-products";

/**
 * Integration checks against the development database: they prove the product
 * panel really writes and reads through Postgres (a product with its variants,
 * a stock change and a pause) instead of only the pure planning step.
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
const createdProductIds: number[] = [];
const createdCategoryIds: number[] = [];

function uniqueSlug(): string {
  return `prueba-producto-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

/** Reuses the dev seed's category, creating a temporary one only if none exists. */
async function ensureCategoryId(): Promise<number> {
  const [existing] = await getDb().select({ id: categories.id }).from(categories).limit(1);
  if (existing) return existing.id;

  const [created] = await getDb()
    .insert(categories)
    .values({ slug: `prueba-categoria-${Date.now()}`, name: "Categoría de prueba" })
    .returning({ id: categories.id });
  createdCategoryIds.push(created.id);
  return created.id;
}

const categoryId = databaseReady ? await ensureCategoryId() : 0;

function productInput(slug: string): ProductWriteInput {
  return {
    name: "Producto de prueba",
    slug,
    categoryId,
    description: "Producto creado por una prueba automática.",
    priceCents: 1_250_000,
    status: "draft",
  };
}

afterAll(async () => {
  if (createdProductIds.length > 0) {
    // Variants and images go with the product through `on delete cascade`.
    await getDb().delete(products).where(inArray(products.id, createdProductIds));
  }
  if (createdCategoryIds.length > 0) {
    await getDb().delete(categories).where(inArray(categories.id, createdCategoryIds));
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("admin products against the database", () => {
  it("creates a product together with its variants", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const result = await store.create(productInput(slug), [
      { size: "M", color: "Rosa", stock: 3, isActive: true },
      { size: "L", color: "Rosa", stock: 0, isActive: true },
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    createdProductIds.push(result.id);

    const detail = await store.detail(result.id);
    expect(detail?.slug).toBe(slug);
    expect(detail?.variants).toHaveLength(2);
    expect(detail?.variants.find((variant) => variant.size === "M")?.stock).toBe(3);
  });

  it("changes one variant's quantity and pauses another", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const created = await store.create(productInput(slug), [
      { size: "S", color: null, stock: 5, isActive: true },
      { size: "M", color: null, stock: 5, isActive: true },
    ]);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    createdProductIds.push(created.id);

    const before = await store.detail(created.id);
    const sizeS = before?.variants.find((variant) => variant.size === "S");
    const sizeM = before?.variants.find((variant) => variant.size === "M");
    expect(sizeS && sizeM).toBeTruthy();
    if (!sizeS || !sizeM) return;

    const quantity = await store.upsertVariant(created.id, {
      id: sizeS.id,
      size: "S",
      color: null,
      stock: 1,
      isActive: true,
    });
    const paused = await store.upsertVariant(created.id, {
      id: sizeM.id,
      size: "M",
      color: null,
      stock: 5,
      isActive: false,
    });
    expect(quantity.ok).toBe(true);
    expect(paused.ok).toBe(true);

    const after = await store.detail(created.id);
    expect(after?.variants.find((variant) => variant.size === "S")?.stock).toBe(1);
    expect(after?.variants.find((variant) => variant.size === "S")?.isActive).toBe(true);
    expect(after?.variants.find((variant) => variant.size === "M")?.isActive).toBe(false);
  });

  it("lists the product's first photo by position, ties broken by id (S14)", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const created = await store.create(productInput(slug), []);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    createdProductIds.push(created.id);

    // Insert one by one so the serial ids are deterministic: `primera` has the
    // lowest id, and it ties at position 0 with `empate` (later, higher id).
    const [primera] = await getDb()
      .insert(productImages)
      .values({
        productId: created.id,
        url: "https://fotos.test/primera.jpg",
        alt: "Primera",
        position: 0,
      })
      .returning({ id: productImages.id });
    await getDb().insert(productImages).values({
      productId: created.id,
      url: "https://fotos.test/segunda.jpg",
      alt: "Segunda",
      position: 1,
    });
    const [empate] = await getDb()
      .insert(productImages)
      .values({
        productId: created.id,
        url: "https://fotos.test/empate.jpg",
        alt: "Empate",
        position: 0,
      })
      .returning({ id: productImages.id });
    expect(empate.id).toBeGreaterThan(primera.id);

    const listed = await store.list({ search: slug });
    const row = listed.find((item) => item.id === created.id);
    expect(row?.photo).toEqual({ url: "https://fotos.test/primera.jpg", alt: "Primera" });
  });

  it("keeps the placeholder (null photo) for a product without photos (S14)", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const created = await store.create(productInput(slug), []);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    createdProductIds.push(created.id);

    const listed = await store.list({ search: slug });
    const row = listed.find((item) => item.id === created.id);
    expect(row?.photo).toBeNull();
  });

  it("updates the product fields and archives it", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const created = await store.create(productInput(slug), []);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    createdProductIds.push(created.id);

    const updated = await store.update(created.id, {
      ...productInput(slug),
      name: "Producto renombrado",
      priceCents: 999_000,
      status: "active",
    });
    expect(updated.ok).toBe(true);

    const afterUpdate = await store.detail(created.id);
    expect(afterUpdate?.name).toBe("Producto renombrado");
    expect(afterUpdate?.priceCents).toBe(999_000);
    expect(afterUpdate?.status).toBe("active");

    await store.archive(created.id);
    expect((await store.detail(created.id))?.status).toBe("archived");
  });

  it("removes one variant without touching the others", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    const created = await store.create(productInput(slug), [
      { size: "S", color: null, stock: 1, isActive: true },
      { size: "M", color: null, stock: 1, isActive: true },
    ]);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    createdProductIds.push(created.id);

    const before = await store.detail(created.id);
    const target = before?.variants.find((variant) => variant.size === "S");
    expect(target).toBeTruthy();
    if (!target) return;

    await store.removeVariant(created.id, target.id);

    const after = await store.detail(created.id);
    expect(after?.variants.map((variant) => variant.size)).toEqual(["M"]);
  });

  it("rejects an invalid price without writing anything", async () => {
    const slug = uniqueSlug();

    const validation = validateProductWrite({
      name: "Producto de prueba",
      slug,
      categoryId,
      description: "",
      priceText: "muy caro",
      status: "draft",
    });

    expect(validation.ok).toBe(false);
    if (validation.ok) return;
    expect(validation.errors.priceText).toBeTruthy();

    const saved = await getDb()
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, slug));
    expect(saved).toHaveLength(0);
  });

  it("rejects a duplicated size+color without writing anything", async () => {
    const store = createAdminProductStore(getDb());
    const slug = uniqueSlug();

    expect(
      findDuplicateVariant([
        { size: "M", color: "Rosa" },
        { size: "M", color: "Rosa" },
      ]),
    ).not.toBeNull();

    const result = await store.create(productInput(slug), [
      { size: "M", color: "Rosa", stock: 1, isActive: true },
      { size: "M", color: "Rosa", stock: 2, isActive: true },
    ]);

    expect(result.ok).toBe(false);

    const saved = await getDb()
      .select({ id: products.id })
      .from(products)
      .where(eq(products.slug, slug));
    expect(saved).toHaveLength(0);
  });
});
