"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME, readSessionSecret, verifySession } from "@/lib/auth";
import {
  PRODUCT_PHOTOS_FOLDER,
  buildImageUrl,
  buildSignedUpload,
  destroyCloudinaryImage,
  type SignedUpload,
} from "@/lib/cloudinary";
import {
  createAdminPhotoStore,
  deriveStoredPhoto,
  validateAttachPayload,
  validateRemovePayload,
  validateReorderPayload,
  type AdminPhoto,
} from "@/lib/admin-photos";

/** What the uploader gets when it asks for a signature (S4, L3-b). */
export type SignUploadState = { ok: true; upload: SignedUpload } | { ok: false; error: string };

/** What the uploader shows after attaching an uploaded photo. */
export type AttachPhotoState = { ok: true; photo: AdminPhoto } | { ok: false; error: string };
export type RemovePhotoState = { ok: true } | { ok: false; error: string };
export type ReorderPhotosState = { ok: true } | { ok: false; error: string };

const GENERIC_ERROR = "No pudimos guardar la foto. Probá de nuevo.";

/**
 * Every action re-checks the session (S3). A Server Action is reachable by a
 * direct POST, so the panel layout's guard is not enough.
 */
async function requireAdmin(): Promise<void> {
  const secret = readSessionSecret();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!secret || !verifySession(token, secret)) redirect("/admin/login");
}

function revalidateProduct(productId: number): void {
  revalidatePath("/admin/productos");
  revalidatePath(`/admin/productos/${productId}`);
}

/**
 * Mints a signed direct upload for one product photo (S4, L3-b). The browser
 * downscales the file first, uploads it straight to Cloudinary with this
 * signature, and sends the `public_id` back to `attachPhotoAction`. Only the
 * public values leave the server: the API secret never does (S10).
 */
export async function signPhotoUploadAction(productId: number): Promise<SignUploadState> {
  await requireAdmin();

  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, error: "No encontramos ese producto." };
  }

  try {
    return { ok: true, upload: buildSignedUpload() };
  } catch {
    return { ok: false, error: "No pudimos preparar la subida. Probá de nuevo." };
  }
}

/**
 * Attaches an already-uploaded photo to a product (T5). The payload is
 * validated with zod, an identifier outside our Cloudinary folder is rejected,
 * and the delivery URL is derived server-side from the `public_id` (never from
 * the browser) so a row can never point at a photo that was not uploaded.
 */
export async function attachPhotoAction(input: {
  productId: number;
  publicId: string;
  alt?: string;
}): Promise<AttachPhotoState> {
  await requireAdmin();

  const parsed = validateAttachPayload(input);
  if (!parsed.ok) {
    return { ok: false, error: parsed.errors.form ?? "Revisá la foto antes de guardarla." };
  }

  let stored: { publicId: string; url: string } | null;
  try {
    stored = deriveStoredPhoto(
      { public_id: parsed.value.publicId },
      buildImageUrl,
      PRODUCT_PHOTOS_FOLDER,
    );
  } catch {
    return { ok: false, error: GENERIC_ERROR };
  }
  if (!stored) return { ok: false, error: "Esa foto no es de nuestra tienda." };

  const result = await createAdminPhotoStore(getDb()).attach(parsed.value.productId, {
    publicId: stored.publicId,
    url: stored.url,
    alt: parsed.value.alt,
  });
  if (!result.ok) return { ok: false, error: result.message };

  revalidateProduct(parsed.value.productId);
  return { ok: true, photo: result.photo };
}

/**
 * Removes one photo (T5): the row goes first, then the Cloudinary destroy runs
 * best effort (L3-b). A Cloudinary hiccup never leaves the panel stuck.
 */
export async function removePhotoAction(input: {
  productId: number;
  imageId: number;
}): Promise<RemovePhotoState> {
  await requireAdmin();

  const parsed = validateRemovePayload(input);
  if (!parsed.ok) return { ok: false, error: parsed.errors.form };

  const result = await createAdminPhotoStore(getDb()).remove(
    parsed.value.productId,
    parsed.value.imageId,
  );
  if (!result.ok) return { ok: false, error: result.message };

  if (result.publicId) await destroyCloudinaryImage(result.publicId);

  revalidateProduct(parsed.value.productId);
  return { ok: true };
}

/**
 * Reorders a product's photos (T5). The payload must be a complete permutation
 * of this product's photos; the store rewrites the positions from 0.
 */
export async function reorderPhotosAction(input: {
  productId: number;
  orderedIds: number[];
}): Promise<ReorderPhotosState> {
  await requireAdmin();

  const parsed = validateReorderPayload(input);
  if (!parsed.ok) return { ok: false, error: parsed.errors.form };

  await createAdminPhotoStore(getDb()).reorder(parsed.value.productId, parsed.value.orderedIds);

  revalidateProduct(parsed.value.productId);
  return { ok: true };
}
