import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, databaseUrl, getDb } from "@/db";
import { categories, products } from "@/db/schema";
import {
  MAX_PRODUCT_PHOTOS,
  createAdminPhotoStore,
  type AdminPhoto,
} from "@/lib/admin-photos";

/**
 * Integration checks against the development database (L3-g): they prove the
 * photo panel really writes `product_images` through Postgres — the five-photo
 * cap, the reorder and the contiguous positions after a delete — instead of
 * only testing the pure planning step. The Cloudinary network call is out of
 * scope here: the store only stores the delivery URL it is handed.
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
  return `prueba-fotos-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

const deliveryUrl = (publicId: string) =>
  `https://res.cloudinary.com/test-cloud/image/upload/f_auto,q_auto,w_1200,c_limit/${publicId}`;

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

async function createProduct(): Promise<number> {
  const [product] = await getDb()
    .insert(products)
    .values({
      slug: uniqueSlug(),
      name: "Producto con fotos",
      description: "Producto creado por una prueba automática.",
      categoryId: await ensureCategoryId(),
      priceCents: 1_000_000,
      status: "draft",
    })
    .returning({ id: products.id });
  createdProductIds.push(product.id);
  return product.id;
}

afterAll(async () => {
  if (createdProductIds.length > 0) {
    // Images go with the product through `on delete cascade`.
    await getDb().delete(products).where(inArray(products.id, createdProductIds));
  }
  if (createdCategoryIds.length > 0) {
    await getDb().delete(categories).where(inArray(categories.id, createdCategoryIds));
  }
  await closeDb();
});

describe.skipIf(!databaseReady)("admin photos against the database", () => {
  it("attaches up to five, rejects the sixth, reorders and keeps positions contiguous after a delete", async () => {
    const productId = await createProduct();
    const store = createAdminPhotoStore(getDb());

    const attached: AdminPhoto[] = [];
    for (let index = 0; index < MAX_PRODUCT_PHOTOS; index += 1) {
      const publicId = `productos/foto-${index}`;
      const result = await store.attach(productId, {
        publicId,
        url: deliveryUrl(publicId),
        alt: "",
      });
      expect(result.ok).toBe(true);
      if (result.ok) attached.push(result.photo);
    }

    const saved = await store.list(productId);
    expect(saved.map((photo) => photo.position)).toEqual([0, 1, 2, 3, 4]);
    expect(saved.map((photo) => photo.publicId)).toEqual(
      attached.map((photo) => photo.publicId),
    );

    const sixth = await store.attach(productId, {
      publicId: "productos/foto-6",
      url: deliveryUrl("productos/foto-6"),
      alt: "",
    });
    expect(sixth.ok).toBe(false);
    expect(await store.list(productId)).toHaveLength(MAX_PRODUCT_PHOTOS);

    // Reorder by reversing the list: every position is rewritten contiguously.
    const reversed = attached.map((photo) => photo.id).reverse();
    await store.reorder(productId, reversed);
    const afterReorder = await store.list(productId);
    expect(afterReorder.map((photo) => photo.id)).toEqual(reversed);
    expect(afterReorder.map((photo) => photo.position)).toEqual([0, 1, 2, 3, 4]);

    // Delete the middle photo: the row goes and the survivors close the gap.
    const removed = await store.remove(productId, reversed[2]);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(removed.publicId).toBe(attached.find((photo) => photo.id === reversed[2])?.publicId);
    }

    const afterDelete = await store.list(productId);
    expect(afterDelete).toHaveLength(MAX_PRODUCT_PHOTOS - 1);
    expect(afterDelete.map((photo) => photo.position)).toEqual([0, 1, 2, 3]);
    expect(afterDelete.map((photo) => photo.id)).toEqual([
      reversed[0],
      reversed[1],
      reversed[3],
      reversed[4],
    ]);
  });

  it("ignores a reorder that is not a complete permutation of this product's photos", async () => {
    const productId = await createProduct();
    const store = createAdminPhotoStore(getDb());

    const first = await store.attach(productId, {
      publicId: "productos/a",
      url: deliveryUrl("productos/a"),
      alt: "",
    });
    const second = await store.attach(productId, {
      publicId: "productos/b",
      url: deliveryUrl("productos/b"),
      alt: "",
    });
    expect(first.ok && second.ok).toBe(true);

    await store.reorder(productId, [999_999]);
    await store.reorder(productId, [1, 2, 3]);

    const saved = await store.list(productId);
    expect(saved.map((photo) => photo.position)).toEqual([0, 1]);
  });
});
