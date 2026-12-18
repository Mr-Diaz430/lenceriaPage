"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import {
  SESSION_COOKIE_NAME,
  readSessionSecret,
  verifySession,
} from "@/lib/auth";
import {
  createAdminProductStore,
  validateProductWrite,
  validateVariantWrite,
  type AdminProductVariant,
  type ProductFieldErrors,
  type VariantFieldErrors,
} from "@/lib/admin-products";

/** What the product form shows after a submit. */
export type ProductFormState = {
  errors?: ProductFieldErrors;
  ok?: boolean;
};

/** What one variant row shows after a save. */
export type VariantFormState = {
  errors?: VariantFieldErrors;
  ok?: boolean;
  variant?: AdminProductVariant;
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

function readProductFields(formData: FormData) {
  return {
    name: readText(formData, "name"),
    slug: readText(formData, "slug"),
    categoryId: readText(formData, "categoryId"),
    description: readText(formData, "description"),
    priceText: readText(formData, "priceText"),
    status: readText(formData, "status"),
  };
}

/** Carga un producto nuevo (T4): valida primero, después escribe. */
export async function createProductAction(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();

  const parsed = validateProductWrite(readProductFields(formData));
  if (!parsed.ok) return { errors: parsed.errors };

  const store = createAdminProductStore(getDb());
  const result = await store.create(parsed.value, []);
  if (!result.ok) return { errors: result.errors };

  revalidatePath("/admin/productos");
  redirect(`/admin/productos/${result.id}`);
}

/** Guarda los datos de un producto existente. */
export async function updateProductAction(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();

  const productId = readPositiveInt(formData.get("productId"));
  if (productId === null) return { errors: { form: "No encontramos ese producto." } };

  const parsed = validateProductWrite(readProductFields(formData));
  if (!parsed.ok) return { errors: parsed.errors };

  const store = createAdminProductStore(getDb());
  const result = await store.update(productId, parsed.value);
  if (!result.ok) return { errors: result.errors };

  revalidatePath("/admin/productos");
  revalidatePath(`/admin/productos/${productId}`);
  return { ok: true };
}

/**
 * Archivar no borra (S2/S6): el producto sale de la tienda pero su historial de
 * pedidos queda intacto.
 */
export async function archiveProductAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const productId = readPositiveInt(formData.get("productId"));
  if (productId === null) redirect("/admin/productos");

  const store = createAdminProductStore(getDb());
  await store.archive(productId);

  revalidatePath("/admin/productos");
  redirect("/admin/productos");
}

/** Guarda la cantidad y el estado de un talle; si no existe, lo crea. */
export async function upsertVariantAction(
  _prev: VariantFormState,
  formData: FormData,
): Promise<VariantFormState> {
  await requireAdmin();

  const productId = readPositiveInt(formData.get("productId"));
  if (productId === null) return { errors: { form: "No encontramos ese producto." } };

  const parsed = validateVariantWrite({
    id: readText(formData, "variantId"),
    size: readText(formData, "size"),
    color: readText(formData, "color"),
    stock: readText(formData, "stock"),
    isActive: readText(formData, "isActive"),
  });
  if (!parsed.ok) return { errors: parsed.errors };

  const store = createAdminProductStore(getDb());
  const result = await store.upsertVariant(productId, parsed.value);
  if (!result.ok) return { errors: result.errors };

  revalidatePath(`/admin/productos/${productId}`);
  return { ok: true, variant: result.variant };
}

/**
 * Quita un talle. Un talle escrito mal por error no puede borrar filas ajenas:
 * el `productId` viaja en el mismo formulario y acota el delete.
 */
export async function removeVariantAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const productId = readPositiveInt(formData.get("productId"));
  const variantId = readPositiveInt(formData.get("variantId"));
  if (productId === null || variantId === null) redirect("/admin/productos");

  const store = createAdminProductStore(getDb());
  await store.removeVariant(productId, variantId);

  revalidatePath(`/admin/productos/${productId}`);
}
