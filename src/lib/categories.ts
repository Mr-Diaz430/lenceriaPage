import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/db";
import { categories, categorySlugs, type Category } from "@/db/schema";
import { slugify } from "@/lib/admin-products";

/**
 * Category store (T3, S1, S2).
 *
 * S1 — "Archivar, nunca borrar": a category is never deleted. `archivedAt` hides
 * it from the storefront and the panel's default list while `products.category_id`
 * keeps pointing at it, so existing products never lose their category.
 *
 * S2 — "Redirigir la URL vieja": every slug a category has ever had stays
 * resolvable. The current slug lives in `categories.slug`; every slug replaced by
 * a rename is kept in `category_slugs`, so `/categoria/<old-slug>` can answer 301
 * to the current one. `resolve` answers which category serves a slug and whether
 * that link must redirect, so the storefront (T5) never re-derives the rule.
 *
 * Slug ownership rule (S2), so a 301 never guesses: a slug belongs to exactly one
 * category, ever. Before a create or rename writes anything, the requested slug
 * is checked against both `categories.slug` (current) and `category_slugs.slug`
 * (history); a claim held by another category is rejected and no stored row
 * changes. The same category may take back a slug it once held: that history row
 * already points at it, so the 301 target stays unambiguous.
 */

/** Category slugs live in a `varchar(64)` column. */
export const MAX_CATEGORY_SLUG_LENGTH = 64;
/** Postgres `unique_violation`. */
const POSTGRES_UNIQUE_VIOLATION = "23505";

const SLUG_TAKEN = "Ese enlace ya está en uso. Probá con otro.";
const MISSING_CATEGORY = "No encontramos esa categoría.";
const MISSING_NAME = "Escribí el nombre de la categoría.";
const MISSING_SLUG = "Poné un nombre o un enlace para la categoría.";

/* -------------------------------------------------------------------------- */
/* Pure rules                                                                  */
/* -------------------------------------------------------------------------- */

/** A slug already owned by a category, from its current value or its history. */
export type SlugClaim = { slug: string; categoryId: number };

/** The category that owns a slug, with the slug it currently answers to. */
export type SlugOwner = { categoryId: number; currentSlug: string };

export type SlugResolution =
  | { kind: "current"; categoryId: number }
  | { kind: "redirect"; categoryId: number; toSlug: string }
  | { kind: "missing" };

/** `"Corpiños"` -> `"corpinos"`: the same readable link a product name produces. */
export function categorySlug(value: string): string {
  return slugify(value).slice(0, MAX_CATEGORY_SLUG_LENGTH).replace(/-+$/, "");
}

/**
 * True when `slug` is claimed by a category other than `reclaimByCategoryId`,
 * in its current value or in its history. The same category may reclaim a slug
 * it once held, so passing its id lets that single claim through; every other
 * claim still rejects. The store calls it with the rows it found for that slug,
 * so a rejected create or rename writes nothing.
 */
export function isSlugClaimed(
  slug: string,
  claims: readonly SlugClaim[],
  reclaimByCategoryId?: number,
): boolean {
  return claims.some(
    (claim) => claim.slug === slug && claim.categoryId !== reclaimByCategoryId,
  );
}

/**
 * S2 rule. A slug currently held by a category is authoritative and answers
 * directly, with no 301. A slug found only in history answers 301 to that
 * category's current slug. Anything else is a 404 (`missing`). When both tables
 * carry the slug the current one wins, so the answer is always deterministic.
 */
export function resolveSlug(input: {
  requested: string;
  currentOwner: SlugOwner | null;
  historyOwner: SlugOwner | null;
}): SlugResolution {
  if (input.currentOwner) {
    return { kind: "current", categoryId: input.currentOwner.categoryId };
  }

  if (input.historyOwner) {
    // A stale history row that already matches the current slug is still the
    // category answering, not a redirect to itself.
    if (input.historyOwner.currentSlug === input.requested) {
      return { kind: "current", categoryId: input.historyOwner.categoryId };
    }
    return {
      kind: "redirect",
      categoryId: input.historyOwner.categoryId,
      toSlug: input.historyOwner.currentSlug,
    };
  }

  return { kind: "missing" };
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type CategoryFieldErrors = Partial<Record<"name" | "slug" | "form", string>>;

export type CategoryWriteInput = { name: string; slug: string };

export type CreateCategoryResult =
  | { ok: true; id: number; slug: string }
  | { ok: false; errors: CategoryFieldErrors };

export type RenameCategoryResult = { ok: true } | { ok: false; errors: CategoryFieldErrors };

/** What a requested slug answers: serve a category, 301 to it, or 404. */
export type CategoryResolution =
  | { kind: "current"; category: Category }
  | { kind: "redirect"; category: Category; toSlug: string }
  | { kind: "missing" };

export type CategoryStore = {
  /** Live categories by default; `includeArchived` adds the hidden ones. */
  list(options?: { includeArchived?: boolean }): Promise<Category[]>;
  create(input: CategoryWriteInput): Promise<CreateCategoryResult>;
  rename(id: number, input: CategoryWriteInput): Promise<RenameCategoryResult>;
  /** Stamps `archivedAt` once; archiving an already-archived category keeps it. */
  archive(id: number): Promise<void>;
  unarchive(id: number): Promise<void>;
  /** Assigns `position` 1..n in the given order. */
  reorder(ids: readonly number[]): Promise<void>;
  resolve(requested: string): Promise<CategoryResolution>;
};

function isUniqueViolation(error: unknown): boolean {
  // Drizzle wraps a driver error in `DrizzleQueryError` (a transaction nests
  // it), so the Postgres code can live on `cause` instead of the top level.
  let current: unknown = error;
  while (typeof current === "object" && current !== null) {
    if ("code" in current && (current as { code?: unknown }).code === POSTGRES_UNIQUE_VIOLATION) {
      return true;
    }
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

/** Every row that already claims `slug`, current and historical. */
async function claimsFor(db: Database, slug: string): Promise<SlugClaim[]> {
  const current = await db
    .select({ slug: categories.slug, categoryId: categories.id })
    .from(categories)
    .where(eq(categories.slug, slug));
  const history = await db
    .select({ slug: categorySlugs.slug, categoryId: categorySlugs.categoryId })
    .from(categorySlugs)
    .where(eq(categorySlugs.slug, slug));

  return [...current, ...history];
}

/** The position a new category takes: after every existing one. */
async function nextPosition(db: Database): Promise<number> {
  const [row] = await db
    .select({ value: sql<number>`coalesce(max(${categories.position}), 0) + 1` })
    .from(categories);
  return Number(row?.value ?? 1);
}

/**
 * Builds the operations the category panel and the storefront use, on the
 * database it is given. Pages and server actions pass `getDb()`; tests pass the
 * real database or a fake.
 */
export function createCategoryStore(db: Database): CategoryStore {
  return {
    async list(options = {}) {
      if (options.includeArchived) {
        return db
          .select()
          .from(categories)
          .orderBy(asc(categories.position), asc(categories.id));
      }
      return db
        .select()
        .from(categories)
        .where(isNull(categories.archivedAt))
        .orderBy(asc(categories.position), asc(categories.id));
    },

    async create(input) {
      const name = input.name.trim();
      const slug = categorySlug(input.slug.trim() || name);
      const errors: CategoryFieldErrors = {};
      if (!name) errors.name = MISSING_NAME;
      if (!slug) errors.slug = MISSING_SLUG;
      if (Object.keys(errors).length > 0) return { ok: false, errors };

      // Ownership is checked before the insert, so a rejected slug never writes.
      if (isSlugClaimed(slug, await claimsFor(db, slug))) {
        return { ok: false, errors: { slug: SLUG_TAKEN } };
      }

      try {
        const [row] = await db
          .insert(categories)
          .values({ slug, name, position: await nextPosition(db) })
          .returning({ id: categories.id });
        return { ok: true, id: row.id, slug };
      } catch (error) {
        if (isUniqueViolation(error)) return { ok: false, errors: { slug: SLUG_TAKEN } };
        console.error("No se pudo crear la categoría", error);
        return { ok: false, errors: { form: "No pudimos guardar la categoría. Probá de nuevo." } };
      }
    },

    async rename(id, input) {
      const name = input.name.trim();
      const slug = categorySlug(input.slug.trim() || name);
      const errors: CategoryFieldErrors = {};
      if (!name) errors.name = MISSING_NAME;
      if (!slug) errors.slug = MISSING_SLUG;
      if (Object.keys(errors).length > 0) return { ok: false, errors };

      const [existing] = await db
        .select({ slug: categories.slug })
        .from(categories)
        .where(eq(categories.id, id));
      if (!existing) return { ok: false, errors: { form: MISSING_CATEGORY } };

      // Keeping the slug is a name-only edit: there is no old URL to redirect.
      if (existing.slug === slug) {
        await db.update(categories).set({ name }).where(eq(categories.id, id));
        return { ok: true };
      }

      if (isSlugClaimed(slug, await claimsFor(db, slug), id)) {
        return { ok: false, errors: { slug: SLUG_TAKEN } };
      }

      try {
        await db.transaction(async (tx) => {
          // A slug this category once held moves back out of history, so the
          // current one can take over without leaving a duplicate claim behind.
          await tx
            .delete(categorySlugs)
            .where(and(eq(categorySlugs.categoryId, id), eq(categorySlugs.slug, slug)));
          // The replaced slug becomes history before the new one takes over.
          await tx.insert(categorySlugs).values({ categoryId: id, slug: existing.slug });
          await tx.update(categories).set({ name, slug }).where(eq(categories.id, id));
        });
        return { ok: true };
      } catch (error) {
        if (isUniqueViolation(error)) return { ok: false, errors: { slug: SLUG_TAKEN } };
        console.error("No se pudo renombrar la categoría", error);
        return { ok: false, errors: { form: "No pudimos guardar la categoría. Probá de nuevo." } };
      }
    },

    async archive(id) {
      // Only the first archive stamps the time, so the panel shows when it hid.
      await db
        .update(categories)
        .set({ archivedAt: sql`now()` })
        .where(and(eq(categories.id, id), isNull(categories.archivedAt)));
    },

    async unarchive(id) {
      await db.update(categories).set({ archivedAt: null }).where(eq(categories.id, id));
    },

    async reorder(ids) {
      await db.transaction(async (tx) => {
        for (let index = 0; index < ids.length; index += 1) {
          await tx
            .update(categories)
            .set({ position: index + 1 })
            .where(eq(categories.id, ids[index]));
        }
      });
    },

    async resolve(requested) {
      const slug = categorySlug(requested.trim());

      const [currentRow] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, slug));
      const [historyRow] = await db
        .select({ category: categories })
        .from(categorySlugs)
        .innerJoin(categories, eq(categorySlugs.categoryId, categories.id))
        .where(eq(categorySlugs.slug, slug));

      const resolution = resolveSlug({
        requested: slug,
        currentOwner: currentRow
          ? { categoryId: currentRow.id, currentSlug: currentRow.slug }
          : null,
        historyOwner: historyRow
          ? { categoryId: historyRow.category.id, currentSlug: historyRow.category.slug }
          : null,
      });

      if (resolution.kind === "missing") return { kind: "missing" };
      if (resolution.kind === "current") {
        // `currentRow` cannot be null: only a current owner yields this kind.
        return currentRow
          ? { kind: "current", category: currentRow }
          : { kind: "missing" };
      }

      return historyRow
        ? { kind: "redirect", category: historyRow.category, toSlug: resolution.toSlug }
        : { kind: "missing" };
    },
  };
}
