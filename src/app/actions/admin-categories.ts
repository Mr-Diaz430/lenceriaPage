"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME, readSessionSecret, verifySession } from "@/lib/auth";
import { createAdminCategoryStore, moveCategoryOrder } from "@/lib/admin-categories";
import type { CategoryFieldErrors } from "@/lib/categories";

/** What the category forms show after a submit. */
export type CategoryFormState = {
  errors?: CategoryFieldErrors;
  ok?: boolean;
};

/**
 * Every action re-checks the session (S3). A Server Action is reachable by a
 * direct POST, so the panel layout's guard is not enough.
 */
async function requireAdmin(): Promise<void> {
  const secret = readSessionSecret();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!secret || !verifySession(token, secret)) redirect("/admin/login");
}

function readText(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
}

function readPositiveInt(value: FormDataEntryValue | null): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * The category list changes, and so do the places that read it: the product
 * form's category picker and the storefront that shows categories in order.
 */
function revalidateCategoryViews(): void {
  revalidatePath("/admin/categorias");
  revalidatePath("/admin/productos");
  revalidatePath("/admin/productos/nuevo");
  revalidatePath("/");
}

/**
 * Crea una categoría (T4): valida primero, después escribe; un enlace ya tomado
 * vuelve como error del campo, no como pantalla rota.
 */
export async function createCategoryAction(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requireAdmin();

  const result = await createAdminCategoryStore(getDb()).create({
    name: readText(formData, "name") ?? "",
    slug: readText(formData, "slug") ?? "",
  });
  if (!result.ok) return { errors: result.errors };

  revalidateCategoryViews();
  redirect("/admin/categorias");
}

/**
 * Cambia el nombre y el enlace público (T4, S2). El enlace viejo queda guardado
 * por el store, así que los links compartidos siguen llegando (redirigen al
 * nuevo) en vez de romperse.
 */
export async function renameCategoryAction(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  await requireAdmin();

  const categoryId = readPositiveInt(formData.get("categoryId"));
  if (categoryId === null) return { errors: { form: "No encontramos esa categoría." } };

  const result = await createAdminCategoryStore(getDb()).rename(categoryId, {
    name: readText(formData, "name") ?? "",
    slug: readText(formData, "slug") ?? "",
  });
  if (!result.ok) return { errors: result.errors };

  revalidateCategoryViews();
  return { ok: true };
}

/**
 * Archiva (T4, S1): “archivar, nunca borrar”. La categoría sale de la tienda pero
 * la fila y sus productos quedan intactos, y sigue en el panel para desarchivarla.
 */
export async function archiveCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const categoryId = readPositiveInt(formData.get("categoryId"));
  if (categoryId === null) redirect("/admin/categorias");

  await createAdminCategoryStore(getDb()).archive(categoryId);

  revalidateCategoryViews();
  redirect("/admin/categorias");
}

/** Vuelve a mostrar en la tienda una categoría archivada (T4, S1). */
export async function unarchiveCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const categoryId = readPositiveInt(formData.get("categoryId"));
  if (categoryId === null) redirect("/admin/categorias");

  await createAdminCategoryStore(getDb()).unarchive(categoryId);

  revalidateCategoryViews();
  redirect("/admin/categorias");
}

/**
 * Mueve una categoría un paso arriba o abajo (T4). El orden nuevo se calcula
 * sobre la lista completa y se guarda de una sola vez, así dos toques seguidos
 * nunca se pisan.
 */
export async function moveCategoryAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const categoryId = readPositiveInt(formData.get("categoryId"));
  const direction = readText(formData, "direction");
  if (categoryId === null || (direction !== "up" && direction !== "down")) {
    redirect("/admin/categorias");
  }

  const store = createAdminCategoryStore(getDb());
  const items = await store.list();
  const next = moveCategoryOrder(
    items.map((item) => item.id),
    categoryId,
    direction,
  );

  if (next) {
    await store.reorder(next);
    revalidateCategoryViews();
  }

  redirect("/admin/categorias");
}
