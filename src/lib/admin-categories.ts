import { count } from "drizzle-orm";
import type { Database } from "@/db";
import { products, type Category } from "@/db/schema";
import {
  createCategoryStore,
  type CategoryWriteInput,
  type CreateCategoryResult,
  type RenameCategoryResult,
} from "@/lib/categories";

/**
 * The category panel's store (T4, S1, S2).
 *
 * It does not own any category rule: every mutation is delegated to the T3
 * `createCategoryStore`, so the slug-ownership and archive rules stay in one
 * place and the panel can never enforce a different one. What this module adds
 * is the owner's list: every category, archived ones included, in public order,
 * each with how many products it holds.
 *
 * Archived categories stay in the list on purpose (S1): archiving hides a
 * category from the storefront, it never removes it, and the owner must always be
 * able to reach it again to unarchive it.
 */

/** One row of the panel list: the category plus how many products it holds. */
export type AdminCategoryListItem = Category & { productCount: number };

export type AdminCategoryStore = {
  /** Every category, archived included, in public order, with product counts. */
  list(): Promise<AdminCategoryListItem[]>;
  create(input: CategoryWriteInput): Promise<CreateCategoryResult>;
  rename(id: number, input: CategoryWriteInput): Promise<RenameCategoryResult>;
  /** Stamps `archivedAt`: the category leaves the storefront without being deleted. */
  archive(id: number): Promise<void>;
  unarchive(id: number): Promise<void>;
  /** Assigns `position` 1..n in the given order. */
  reorder(ids: readonly number[]): Promise<void>;
};

export type MoveDirection = "up" | "down";

/**
 * The id order after moving `id` one step in `direction`, or `null` when the
 * move would leave the list (already first going up, already last going down) or
 * the id is not in it. Pure, so the move button and the server action agree.
 */
export function moveCategoryOrder(
  ids: readonly number[],
  id: number,
  direction: MoveDirection,
): number[] | null {
  const index = ids.indexOf(id);
  if (index === -1) return null;

  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return null;

  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Builds the panel operations on the database it is given. Pages and server
 * actions pass `getDb()`; tests pass the real database.
 */
export function createAdminCategoryStore(db: Database): AdminCategoryStore {
  const categoriesStore = createCategoryStore(db);

  return {
    async list() {
      // Reuse the store's ordering and archive handling instead of re-deriving it.
      const rows = await categoriesStore.list({ includeArchived: true });

      // Count every product the category holds, whatever its status: the panel
      // manages drafts and archived products too, so the total is the honest one.
      const counts = await db
        .select({ categoryId: products.categoryId, value: count(products.id) })
        .from(products)
        .groupBy(products.categoryId);
      const countByCategory = new Map(
        counts.map((row) => [row.categoryId, Number(row.value)]),
      );

      return rows.map((row) => ({
        ...row,
        productCount: countByCategory.get(row.id) ?? 0,
      }));
    },

    create: (input) => categoriesStore.create(input),
    rename: (id, input) => categoriesStore.rename(id, input),
    archive: (id) => categoriesStore.archive(id),
    unarchive: (id) => categoriesStore.unarchive(id),
    reorder: (ids) => categoriesStore.reorder(ids),
  };
}
