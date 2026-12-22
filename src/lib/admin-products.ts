import { and, asc, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import {
  productImages,
  products,
  variants,
  type Category,
  type Product,
  type ProductImage,
  type Variant,
} from "@/db/schema";
import { formatArs } from "@/lib/money";
import { foldText, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/text";

/**
 * The product panel's pure core (T4, S1, S2, L3-e).
 *
 * Everything in this module is client-safe on purpose: the panel's form and the
 * variant editor import the slug, price and stock rules from here so the UI and
 * the server never disagree. The database access is built by
 * `createAdminProductStore(db)`, which receives the connection as a parameter
 * instead of reaching for `@/db` at import time; that keeps this module free of
 * server-only imports and gives tests an injectable seam.
 *
 * Stock is never derived from orders and never decremented anywhere (L3-e): the
 * only writer is the owner typing a number here.
 */

/** A size below this many units shows the low-stock warning (S2). */
export const LOW_STOCK_THRESHOLD = 2;
/** Stock is a whole number of units, never negative and never above this. */
export const MAX_STOCK = 999;
/** The schema caps a slug at 96 characters. */
export const MAX_SLUG_LENGTH = 96;
/** Postgres `integer` upper bound, so a price can never overflow. */
const MAX_PRICE_CENTS = 2_147_483_647;
/** Postgres `unique_violation`. */
const POSTGRES_UNIQUE_VIOLATION = "23505";

export type AdminProductStatus = Product["status"];

export type AdminProductVariant = {
  id: number;
  size: string;
  color: string | null;
  stock: number;
  isActive: boolean;
};

/** What the list thumbnail needs: the first photo's URL and its stored alt. */
export type AdminProductPhoto = {
  url: string;
  alt: string;
};

export type AdminProductListItem = {
  id: number;
  slug: string;
  name: string;
  categoryName: string;
  priceCents: number;
  status: AdminProductStatus;
  stockUnits: number;
  /** The product's first photo, or `null` when it has none (S14). */
  photo: AdminProductPhoto | null;
};

export type AdminProductDetail = {
  id: number;
  slug: string;
  name: string;
  description: string;
  categoryId: number;
  categoryName: string;
  priceCents: number;
  status: AdminProductStatus;
  variants: AdminProductVariant[];
};

export type AdminProductFilters = {
  search?: string;
  categoryId?: number;
  status?: AdminProductStatus;
};

export type ProductFieldErrors = Partial<
  Record<
    "name" | "slug" | "categoryId" | "description" | "priceText" | "status" | "form",
    string
  >
>;

export type VariantFieldErrors = Partial<
  Record<"size" | "color" | "stock" | "isActive" | "form", string>
>;

export type ProductWriteInput = {
  name: string;
  slug: string;
  categoryId: number;
  description: string;
  priceCents: number;
  status: AdminProductStatus;
};

export type VariantWriteInput = {
  id?: number;
  size: string;
  color: string | null;
  stock: number;
  isActive: boolean;
};

export type CreateProductResult =
  | { ok: true; id: number }
  | { ok: false; errors: ProductFieldErrors };

export type UpdateProductResult = { ok: true } | { ok: false; errors: ProductFieldErrors };

export type UpsertVariantResult =
  | { ok: true; variant: AdminProductVariant }
  | { ok: false; errors: VariantFieldErrors };

/* -------------------------------------------------------------------------- */
/* Pure rules                                                                  */
/* -------------------------------------------------------------------------- */

/** `"Corpiño Ñandú"` -> `"corpino-nandu"`: a plain, readable, accent-free link. */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

const PESO_PATTERN = /^(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/;

/**
 * Reads Argentine peso text the way the owner writes it: `"12.500"`, `"12500"`
 * or `"12.500,50"`. Anything ambiguous is rejected instead of guessed.
 */
export function parsePesosToCents(text: unknown): number | null {
  if (typeof text !== "string") return null;

  const cleaned = text.trim().replace(/^\$\s*/, "").replace(/\s/g, "");
  if (!cleaned) return null;

  const match = PESO_PATTERN.exec(cleaned);
  if (!match) return null;

  const integerDigits = match[1].replace(/\./g, "");
  const decimalDigits = (match[2] ?? "0").padEnd(2, "0");
  const cents = Number(integerDigits) * 100 + Number(decimalDigits);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** The editable price text for an existing product (`1250050` -> `"12.500,50"`). */
export function centsToPesoText(cents: number): string {
  return formatArs(cents).replace(/^\$/, "");
}

/** Keeps a whole quantity inside `0..MAX_STOCK`, or returns `null` for nonsense. */
export function validateStock(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 && value <= MAX_STOCK ? value : null;
  }
  if (typeof value !== "string") return null;

  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isInteger(parsed) && parsed <= MAX_STOCK ? parsed : null;
}

export type StockLevel = "empty" | "low" | "ok";

/** `0` is empty, `1..2` is a low-stock warning, above that is fine (S2). */
export function classifyStock(stock: number): StockLevel {
  if (stock <= 0) return "empty";
  if (stock <= LOW_STOCK_THRESHOLD) return "low";
  return "ok";
}

export function normalizeSize(size: string): string {
  return size.trim().toUpperCase();
}

export function normalizeColor(color: string | null | undefined): string | null {
  const trimmed = (color ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Compact stock line for the list: `"3 de 5 talles con stock"`. A size counts
 * only while at least one of its variants is offered and has units, because a
 * paused variant is hidden from the storefront even with stock (S2).
 */
export function stockSummary(
  rows: ReadonlyArray<Pick<AdminProductVariant, "size" | "color" | "stock" | "isActive">>,
): string {
  const sizes = new Set<string>();
  const sizesWithStock = new Set<string>();

  for (const row of rows) {
    const size = normalizeSize(row.size);
    if (!size) continue;
    sizes.add(size);
    if (row.isActive && row.stock > 0) sizesWithStock.add(size);
  }

  if (sizes.size === 0) return "Sin talles cargados";
  return `${sizesWithStock.size} de ${sizes.size} talles con stock`;
}

/**
 * Available units for the list (S9): the sum of `stock` over the product's
 * active variants only. A paused variant is hidden from the storefront even
 * with stock, so it does not count — the same `isActive` rule `stockSummary`
 * applies. `0` means the shelf is empty and the list shows "Sin stock".
 */
export function stockUnits(
  rows: ReadonlyArray<Pick<AdminProductVariant, "stock" | "isActive">>,
): number {
  return rows.reduce((total, row) => (row.isActive ? total + row.stock : total), 0);
}

/** A candidate photo row when resolving the first one per product (S14). */
export type ProductPhotoRow = Pick<
  ProductImage,
  "id" | "productId" | "position" | "url" | "alt"
>;

/**
 * Resolves each product's first photo (S14): the lowest `position`, ties broken
 * by the lowest `id`. Products with no photos are simply absent from the map,
 * so the caller falls back to `null` and the table keeps its placeholder.
 */
export function selectFirstPhotos(
  rows: ReadonlyArray<ProductPhotoRow>,
): Map<number, AdminProductPhoto> {
  const ordered = [...rows].sort((a, b) => a.position - b.position || a.id - b.id);
  const photos = new Map<number, AdminProductPhoto>();

  for (const row of ordered) {
    if (!photos.has(row.productId)) {
      photos.set(row.productId, { url: row.url, alt: row.alt });
    }
  }

  return photos;
}

/** One comparable key per size+color, the way the schema's unique index sees it. */
function variantKey(size: string, color: string | null): string {
  return `${normalizeSize(size)}\u0000${normalizeColor(color) ?? "\u0000"}`;
}

/** True when `candidate` repeats a size+color already present in `rows`. */
export function hasDuplicateVariant(
  candidate: { size: string; color: string | null },
  rows: ReadonlyArray<{ size: string; color: string | null }>,
): boolean {
  const key = variantKey(candidate.size, candidate.color);
  return rows.some((row) => variantKey(row.size, row.color) === key);
}

/**
 * The first row that repeats an earlier size+color, matching the schema's
 * `variants_product_size_color_key` unique constraint (a null color is a value).
 * The size is compared upper-case because that is how it is stored.
 */
export function findDuplicateVariant(
  rows: ReadonlyArray<{ size: string; color: string | null }>,
): { index: number; size: string; color: string | null } | null {
  const seen = new Set<string>();

  for (let index = 0; index < rows.length; index += 1) {
    const key = variantKey(rows[index].size, rows[index].color);
    if (seen.has(key)) {
      return {
        index,
        size: normalizeSize(rows[index].size),
        color: normalizeColor(rows[index].color),
      };
    }
    seen.add(key);
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                  */
/* -------------------------------------------------------------------------- */

const productSchema = z.object({
  name: z
    .string({ error: "Escribí el nombre del producto." })
    .trim()
    .min(2, "Escribí el nombre del producto.")
    .max(120, "El nombre es muy largo."),
  slug: z.string({ error: "El enlace no es válido." }).max(120, "El enlace es muy largo."),
  categoryId: z
    .coerce.number({ error: "Elegí una categoría." })
    .int({ error: "Elegí una categoría." })
    .positive({ error: "Elegí una categoría." }),
  description: z.string({ error: "La descripción no es válida." }).trim().max(2000, "La descripción es muy larga."),
  priceText: z.string({ error: "Escribí el precio." }).trim().min(1, "Escribí el precio."),
  status: z.enum(["draft", "active", "archived"], {
    error: "Elegí si el producto está publicado.",
  }),
});

export type ProductWriteRaw = {
  name?: unknown;
  slug?: unknown;
  categoryId?: unknown;
  description?: unknown;
  priceText?: unknown;
  status?: unknown;
};

export function validateProductWrite(
  raw: ProductWriteRaw,
): { ok: true; value: ProductWriteInput } | { ok: false; errors: ProductFieldErrors } {
  const parsed = productSchema.safeParse(raw);
  const errors: ProductFieldErrors = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !(field in errors)) {
        errors[field as keyof ProductFieldErrors] = issue.message;
      }
    }
    return { ok: false, errors };
  }

  const slug = slugify(parsed.data.slug.trim() || parsed.data.name);
  if (!slug) errors.slug = "Poné un nombre o un enlace para el producto.";

  const priceCents = parsePesosToCents(parsed.data.priceText);
  if (priceCents === null) {
    errors.priceText = "Escribí el precio con números, por ejemplo 12.500.";
  } else if (priceCents <= 0) {
    errors.priceText = "El precio tiene que ser mayor a cero.";
  } else if (priceCents > MAX_PRICE_CENTS) {
    errors.priceText = "Ese precio es demasiado alto.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      name: parsed.data.name,
      slug,
      categoryId: parsed.data.categoryId,
      description: parsed.data.description,
      priceCents: priceCents as number,
      status: parsed.data.status,
    },
  };
}

const variantSchema = z.object({
  size: z
    .string({ error: "Escribí el talle." })
    .trim()
    .min(1, "Escribí el talle.")
    .max(16, "El talle es muy largo."),
  color: z.string({ error: "El color no es válido." }).trim().max(40, "El color es muy largo."),
});

export type VariantWriteRaw = {
  id?: unknown;
  size?: unknown;
  color?: unknown;
  stock?: unknown;
  isActive?: unknown;
};

function readBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "true" || value === "on";
}

export function validateVariantWrite(
  raw: VariantWriteRaw,
): { ok: true; value: VariantWriteInput } | { ok: false; errors: VariantFieldErrors } {
  const parsed = variantSchema.safeParse(raw);
  const errors: VariantFieldErrors = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !(field in errors)) {
        errors[field as keyof VariantFieldErrors] = issue.message;
      }
    }
  }

  const stock = validateStock(raw.stock);
  if (stock === null) errors.stock = "Poné una cantidad entre 0 y 999.";

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const rawId = raw.id;
  const id =
    rawId === undefined || rawId === null || rawId === ""
      ? undefined
      : Number.isInteger(Number(rawId)) && Number(rawId) > 0
        ? Number(rawId)
        : undefined;

  return {
    ok: true,
    value: {
      id,
      size: normalizeSize(parsed.data!.size),
      color: normalizeColor(parsed.data!.color),
      stock: stock as number,
      isActive: readBoolean(raw.isActive),
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type AdminProductStore = {
  list(filters?: AdminProductFilters): Promise<AdminProductListItem[]>;
  detail(id: number): Promise<AdminProductDetail | null>;
  create(input: ProductWriteInput, variants: VariantWriteInput[]): Promise<CreateProductResult>;
  update(id: number, input: ProductWriteInput): Promise<UpdateProductResult>;
  archive(id: number): Promise<void>;
  upsertVariant(productId: number, variant: VariantWriteInput): Promise<UpsertVariantResult>;
  removeVariant(productId: number, variantId: number): Promise<void>;
};

function toAdminVariant(row: Variant): AdminProductVariant {
  return {
    id: row.id,
    size: row.size,
    color: row.color,
    stock: row.stock,
    isActive: row.isActive,
  };
}

function toListItem(
  row: Product & { category: Category; variants: Variant[] },
  photo: AdminProductPhoto | null,
): AdminProductListItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    categoryName: row.category.name,
    priceCents: row.priceCents,
    status: row.status,
    stockUnits: stockUnits(row.variants),
    photo,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === POSTGRES_UNIQUE_VIOLATION
  );
}

/**
 * Builds the read/write operations the panel uses, on the database it is given.
 * Pages and server actions pass `getDb()`; tests pass a real or fake database.
 */
export function createAdminProductStore(db: Database): AdminProductStore {
  return {
    async list(filters = {}) {
      const conditions: SQL[] = [];
      if (filters.status) conditions.push(eq(products.status, filters.status));
      if (filters.categoryId !== undefined) {
        conditions.push(eq(products.categoryId, filters.categoryId));
      }

      const folded = foldText(filters.search ?? "").trim();
      if (folded) {
        const pattern = `%${folded}%`;
        const searchCondition = or(
          sql`lower(translate(${products.name}, ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO})) like ${pattern}`,
          sql`lower(${products.slug}) like ${pattern}`,
        );
        if (searchCondition) conditions.push(searchCondition);
      }

      const rows = await db.query.products.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        orderBy: [desc(products.createdAt), asc(products.name)],
        with: { category: true, variants: true },
      });

      if (rows.length === 0) return [];

      // One extra query for the whole page, never one per product: fetch every
      // photo of the listed products, then keep the first per product in memory.
      const photoRows = await db
        .select({
          id: productImages.id,
          productId: productImages.productId,
          position: productImages.position,
          url: productImages.url,
          alt: productImages.alt,
        })
        .from(productImages)
        .where(inArray(productImages.productId, rows.map((row) => row.id)));

      const photos = selectFirstPhotos(photoRows);

      return rows.map((row) => toListItem(row, photos.get(row.id) ?? null));
    },

    async detail(id) {
      const row = await db.query.products.findFirst({
        where: eq(products.id, id),
        with: { category: true, variants: true },
      });
      if (!row) return null;

      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        categoryId: row.categoryId,
        categoryName: row.category.name,
        priceCents: row.priceCents,
        status: row.status,
        variants: row.variants.map(toAdminVariant),
      };
    },

    async create(input, variantRows) {
      const duplicate = findDuplicateVariant(variantRows);
      if (duplicate) {
        return {
          ok: false,
          errors: { form: "Hay dos talles repetidos. Revisá la lista antes de guardar." },
        };
      }

      try {
        const id = await db.transaction(async (tx) => {
          const [inserted] = await tx
            .insert(products)
            .values({
              name: input.name,
              slug: input.slug,
              description: input.description,
              categoryId: input.categoryId,
              priceCents: input.priceCents,
              status: input.status,
            })
            .returning({ id: products.id });

          if (variantRows.length > 0) {
            await tx.insert(variants).values(
              variantRows.map((row) => ({
                productId: inserted.id,
                size: row.size,
                color: row.color,
                stock: row.stock,
                isActive: row.isActive,
              })),
            );
          }

          return inserted.id;
        });

        return { ok: true, id };
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { ok: false, errors: { slug: "Ese enlace ya está en uso. Probá con otro." } };
        }
        console.error("No se pudo crear el producto", error);
        return { ok: false, errors: { form: "No pudimos guardar el producto. Probá de nuevo." } };
      }
    },

    async update(id, input) {
      try {
        await db
          .update(products)
          .set({
            name: input.name,
            slug: input.slug,
            description: input.description,
            categoryId: input.categoryId,
            priceCents: input.priceCents,
            status: input.status,
          })
          .where(eq(products.id, id));
        return { ok: true };
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { ok: false, errors: { slug: "Ese enlace ya está en uso. Probá con otro." } };
        }
        console.error("No se pudo actualizar el producto", error);
        return { ok: false, errors: { form: "No pudimos guardar el producto. Probá de nuevo." } };
      }
    },

    async archive(id) {
      await db.update(products).set({ status: "archived" }).where(eq(products.id, id));
    },

    async upsertVariant(productId, variant) {
      try {
        if (variant.id !== undefined) {
          const [row] = await db
            .update(variants)
            .set({
              size: variant.size,
              color: variant.color,
              stock: variant.stock,
              isActive: variant.isActive,
            })
            .where(and(eq(variants.id, variant.id), eq(variants.productId, productId)))
            .returning();

          if (!row) {
            return { ok: false, errors: { form: "No encontramos ese talle para guardarlo." } };
          }
          return { ok: true, variant: toAdminVariant(row) };
        }

        const [row] = await db
          .insert(variants)
          .values({
            productId,
            size: variant.size,
            color: variant.color,
            stock: variant.stock,
            isActive: variant.isActive,
          })
          .returning();

        return { ok: true, variant: toAdminVariant(row) };
      } catch (error) {
        if (isUniqueViolation(error)) {
          return { ok: false, errors: { size: "Ya tenés ese talle con ese color." } };
        }
        console.error("No se pudo guardar el talle", error);
        return { ok: false, errors: { form: "No pudimos guardar el talle. Probá de nuevo." } };
      }
    },

    async removeVariant(productId, variantId) {
      await db
        .delete(variants)
        .where(and(eq(variants.id, variantId), eq(variants.productId, productId)));
    },
  };
}

