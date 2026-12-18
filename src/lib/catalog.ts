import { and, asc, count, desc, eq, gt, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, type Database } from "@/db";
import {
  categories,
  productImages,
  products,
  variants,
  type Category,
  type Product,
  type ProductImage,
  type Variant,
} from "@/db/schema";
import { compareSizes, availableSizes, isSoldOut } from "@/lib/sizes";
import { foldText, SQL_ACCENTS_FROM, SQL_ACCENTS_TO } from "@/lib/text";

export type ProductSort = "novedades" | "precio-asc" | "precio-desc";

export const PRODUCT_SORTS: Array<{ value: ProductSort; label: string }> = [
  { value: "novedades", label: "Novedades" },
  { value: "precio-asc", label: "Menor precio" },
  { value: "precio-desc", label: "Mayor precio" },
];

export function isProductSort(value: string | undefined): value is ProductSort {
  return PRODUCT_SORTS.some((sort) => sort.value === value);
}

export type CategorySummary = Category & { productCount: number };

export type ProductSummary = {
  slug: string;
  name: string;
  priceCents: number;
  categoryName: string;
  categorySlug: string;
  image: { url: string; alt: string } | null;
  sizes: string[];
  soldOut: boolean;
};

export type ProductDetail = ProductSummary & {
  description: string;
  images: Array<{ url: string; alt: string }>;
  variants: Variant[];
};

type ProductRow = Product & {
  category: Category;
  images: ProductImage[];
  variants: Variant[];
};

const SORT_ORDER: Record<ProductSort, SQL[]> = {
  novedades: [desc(products.createdAt), asc(products.name)],
  "precio-asc": [asc(products.priceCents), asc(products.name)],
  "precio-desc": [desc(products.priceCents), asc(products.name)],
};

function toSummary(row: ProductRow): ProductSummary {
  const [image] = row.images;
  return {
    slug: row.slug,
    name: row.name,
    priceCents: row.priceCents,
    categoryName: row.category.name,
    categorySlug: row.category.slug,
    image: image ? { url: image.url, alt: image.alt } : null,
    sizes: availableSizes(row.variants),
    soldOut: isSoldOut(row.variants),
  };
}

/** Categories with their live product count, in public order. */
async function selectCategories(
  db: Database,
  options: { includeArchived: boolean },
): Promise<CategorySummary[]> {
  return db
    .select({
      id: categories.id,
      slug: categories.slug,
      name: categories.name,
      position: categories.position,
      archivedAt: categories.archivedAt,
      productCount: count(products.id),
    })
    .from(categories)
    .leftJoin(
      products,
      and(eq(products.categoryId, categories.id), eq(products.status, "active")),
    )
    // S1: the storefront hides archived categories; the panel asks for them too.
    .where(options.includeArchived ? undefined : isNull(categories.archivedAt))
    .groupBy(categories.id)
    .orderBy(asc(categories.position));
}

/**
 * Every category, archived included. The panel lists them all so the owner can
 * always unarchive one (S1); the storefront uses `listStorefrontCategories`.
 */
export async function listCategories(db: Database = getDb()): Promise<CategorySummary[]> {
  return selectCategories(db, { includeArchived: true });
}

/**
 * S1: the categories the store may show. An archived category disappears from
 * the header nav, the footer and the home page, all of which read this list.
 */
export async function listStorefrontCategories(
  db: Database = getDb(),
): Promise<CategorySummary[]> {
  return selectCategories(db, { includeArchived: false });
}

/** Every size a shopper can actually buy right now, for the filter row. */
export async function listAvailableSizes(): Promise<string[]> {
  const rows = await getDb()
    .selectDistinct({ size: variants.size })
    .from(variants)
    .innerJoin(products, eq(variants.productId, products.id))
    .where(
      and(eq(products.status, "active"), eq(variants.isActive, true), gt(variants.stock, 0)),
    );

  return rows.map((row) => row.size).sort(compareSizes);
}

function sizeIsBuyable(sizes: string[], db: Database): SQL {
  return inArray(
    products.id,
    db
      .select({ id: variants.productId })
      .from(variants)
      .where(
        and(
          inArray(variants.size, sizes),
          eq(variants.isActive, true),
          gt(variants.stock, 0),
        ),
      ),
  );
}

export async function listProducts(
  options: {
    categoryId?: number;
    sizes?: string[];
    sort?: ProductSort;
  } = {},
  db: Database = getDb(),
): Promise<ProductSummary[]> {
  const filters: SQL[] = [eq(products.status, "active")];
  if (options.categoryId !== undefined) filters.push(eq(products.categoryId, options.categoryId));
  if (options.sizes?.length) filters.push(sizeIsBuyable(options.sizes, db));

  const rows = await db.query.products.findMany({
    where: and(...filters),
    orderBy: SORT_ORDER[options.sort ?? "novedades"],
    with: {
      category: true,
      images: { orderBy: [asc(productImages.position)], limit: 1 },
      variants: true,
    },
  });

  return rows.map(toSummary);
}

export async function getProductBySlug(
  slug: string,
  db: Database = getDb(),
): Promise<ProductDetail | null> {
  const row = await db.query.products.findFirst({
    where: and(eq(products.slug, slug), eq(products.status, "active")),
    with: {
      category: true,
      images: { orderBy: [asc(productImages.position)] },
      variants: true,
    },
  });

  if (!row) return null;

  return {
    ...toSummary(row),
    description: row.description,
    images: row.images.map((image) => ({ url: image.url, alt: image.alt })),
    variants: row.variants,
  };
}

/** Searches name and description, ignoring accents and case on both sides. */
export async function searchProducts(
  term: string,
  db: Database = getDb(),
): Promise<ProductSummary[]> {
  const folded = foldText(term).trim();
  if (!folded) return [];

  const pattern = `%${folded}%`;
  const sqlName = sql`lower(translate(${products.name}, ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}))`;
  const sqlDescription = sql`lower(translate(${products.description}, ${SQL_ACCENTS_FROM}, ${SQL_ACCENTS_TO}))`;

  const rows = await db.query.products.findMany({
    where: and(
      eq(products.status, "active"),
      or(sql`${sqlName} like ${pattern}`, sql`${sqlDescription} like ${pattern}`),
    ),
    orderBy: SORT_ORDER.novedades,
    with: {
      category: true,
      images: { orderBy: [asc(productImages.position)], limit: 1 },
      variants: true,
    },
  });

  return rows.map(toSummary);
}
