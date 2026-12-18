import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/db";
import { productImages, type ProductImage } from "@/db/schema";

/**
 * The photo manager's pure core (T5, S4, S8).
 *
 * Like `admin-photos`'s sibling `admin-products.ts`, everything here is
 * client-safe on purpose: the panel's uploader imports the crop arithmetic and
 * the five-photo limit from here so the browser and the server agree. The
 * database access is built by `createAdminPhotoStore(db)`, which receives the
 * connection as a parameter; that keeps this module free of server-only imports
 * (no `@/lib/cloudinary`, which carries `node:crypto`) and gives tests an
 * injectable seam.
 *
 * The Cloudinary delivery URL is derived from the uploaded `public_id` through
 * an injected `deliveryUrl` callback: `buildImageUrl` stays the single owner of
 * the transformation, while this module stays free of the server-only module.
 */

/** Up to five photos per product (S8). */
export const MAX_PRODUCT_PHOTOS = 5;
/** Photos are downscaled to this width at most before upload (S8). */
export const PHOTO_TARGET_WIDTH = 1200;
/** The approved portrait crop (S8): 4 units wide for every 5 tall. */
export const PHOTO_ASPECT_RATIO = 4 / 5;
/** The schema caps `alt` at 160 characters. */
export const MAX_ALT_LENGTH = 160;

/** What the owner sees when the product already has the maximum photos. */
export const PHOTO_LIMIT_MESSAGE = `Ya tenés ${MAX_PRODUCT_PHOTOS} fotos. Borrá una para subir otra.`;

/* -------------------------------------------------------------------------- */
/* Crop and downscale arithmetic (S8)                                          */
/* -------------------------------------------------------------------------- */

export type PhotoCrop = { left: number; top: number; width: number; height: number };

export type PhotoPlan = {
  /** The rectangle of the source to keep, centred on the 4:5 target. */
  crop: PhotoCrop;
  /** The size the browser canvas should draw that crop at. */
  output: { width: number; height: number };
};

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

/**
 * Plans the browser-side crop and downscale for a source image (S8): trim it to
 * a centred 4:5 portrait, then cap the output width at 1200px without ever
 * upscaling. A source without real pixels returns `null` instead of guessing.
 */
export function planPhotoCrop(sourceWidth: number, sourceHeight: number): PhotoPlan | null {
  if (!isPositiveInteger(sourceWidth) || !isPositiveInteger(sourceHeight)) return null;

  let cropWidth: number;
  let cropHeight: number;

  if (sourceWidth / sourceHeight > PHOTO_ASPECT_RATIO) {
    // Wider than 4:5: keep the full height and trim the sides.
    cropHeight = sourceHeight;
    cropWidth = Math.round(sourceHeight * PHOTO_ASPECT_RATIO);
  } else {
    // Taller than 4:5: keep the full width and trim top and bottom.
    cropWidth = sourceWidth;
    cropHeight = Math.round(sourceWidth / PHOTO_ASPECT_RATIO);
  }

  cropWidth = Math.min(cropWidth, sourceWidth);
  cropHeight = Math.min(cropHeight, sourceHeight);

  const left = Math.floor((sourceWidth - cropWidth) / 2);
  const top = Math.floor((sourceHeight - cropHeight) / 2);

  const outputWidth = Math.min(cropWidth, PHOTO_TARGET_WIDTH);
  const outputHeight = Math.round(outputWidth / PHOTO_ASPECT_RATIO);

  return {
    crop: { left, top, width: cropWidth, height: cropHeight },
    output: { width: outputWidth, height: outputHeight },
  };
}

/* -------------------------------------------------------------------------- */
/* Folder, limit and ordering rules (S4, S8)                                   */
/* -------------------------------------------------------------------------- */

/**
 * Only identifiers inside our own Cloudinary folder may be attached (L3-b):
 * `productos/foto-1` and `productos` are ours, `productos-otra/foto-1` and
 * `otra/foto-1` are not.
 */
export function isInsideFolder(publicId: string, folder: string): boolean {
  const value = publicId.trim();
  const root = folder.trim();
  if (!value || !root) return false;
  return value === root || value.startsWith(`${root}/`);
}

/** True while a product with `currentCount` photos can take one more (S8). */
export function canAttachPhoto(currentCount: number): boolean {
  return Number.isInteger(currentCount) && currentCount >= 0 && currentCount < MAX_PRODUCT_PHOTOS;
}

export type Positioned = { id: number; position: number };

/**
 * Renumbers rows contiguously from 0, ordered by their current position and
 * then by id so the result is deterministic. This is what closes the gap after
 * a delete and what makes a reorder stick.
 */
export function normalizePositions(rows: readonly Positioned[]): Array<{ id: number; position: number }> {
  return [...rows]
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map((row, index) => ({ id: row.id, position: index }));
}

/** True when `orderedIds` is exactly one of each id in `existingIds`. */
export function isCompleteReorder(
  orderedIds: readonly number[],
  existingIds: readonly number[],
): boolean {
  if (orderedIds.length !== existingIds.length) return false;

  const expected = new Set(existingIds);
  const seen = new Set<number>();

  for (const id of orderedIds) {
    if (!Number.isInteger(id) || !expected.has(id) || seen.has(id)) return false;
    seen.add(id);
  }

  return true;
}

/* -------------------------------------------------------------------------- */
/* Delivery URL and public identifier (S4, S8)                                 */
/* -------------------------------------------------------------------------- */

/** The part of a Cloudinary upload response this module needs. */
export type CloudinaryUpload = { public_id: string };

/**
 * Turns an uploaded result into the row we store: the public identifier plus
 * the optimized delivery URL. An identifier outside our folder is refused, and
 * the URL is always produced by the injected `deliveryUrl` (`buildImageUrl` on
 * the server), so a client can never point a row at an arbitrary URL.
 */
export function deriveStoredPhoto(
  upload: CloudinaryUpload,
  deliveryUrl: (publicId: string) => string,
  folder: string,
): { publicId: string; url: string } | null {
  const publicId = upload?.public_id?.trim();
  if (!publicId || !isInsideFolder(publicId, folder)) return null;
  return { publicId, url: deliveryUrl(publicId) };
}

/* -------------------------------------------------------------------------- */
/* Payload validation (T5)                                                     */
/* -------------------------------------------------------------------------- */

export type AttachPayload = { productId: number; publicId: string; alt: string };
export type AttachPayloadErrors = Partial<Record<"productId" | "publicId" | "alt" | "form", string>>;

const attachSchema = z.object({
  productId: z.coerce
    .number({ error: "No encontramos ese producto." })
    .int({ error: "No encontramos ese producto." })
    .positive({ error: "No encontramos ese producto." }),
  publicId: z
    .string({ error: "Falta la foto." })
    .trim()
    .min(1, "Falta la foto.")
    .max(200, "El nombre de la foto es muy largo."),
  alt: z
    .string({ error: "El texto de la foto no es válido." })
    .trim()
    .max(MAX_ALT_LENGTH, "El texto de la foto es muy largo.")
    .optional()
    .default(""),
});

export function validateAttachPayload(raw: {
  productId?: unknown;
  publicId?: unknown;
  alt?: unknown;
}): { ok: true; value: AttachPayload } | { ok: false; errors: AttachPayloadErrors } {
  const parsed = attachSchema.safeParse(raw);
  if (parsed.success) return { ok: true, value: parsed.data };

  const errors: AttachPayloadErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !(field in errors)) {
      errors[field as keyof AttachPayloadErrors] = issue.message;
    }
  }
  if (Object.keys(errors).length === 0) errors.form = "Revisá la foto antes de guardarla.";
  return { ok: false, errors };
}

export type RemovePayload = { productId: number; imageId: number };

const removeSchema = z.object({
  productId: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});

export function validateRemovePayload(raw: {
  productId?: unknown;
  imageId?: unknown;
}): { ok: true; value: RemovePayload } | { ok: false; errors: { form: string } } {
  const parsed = removeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: { form: "No encontramos esa foto." } };
  return { ok: true, value: parsed.data };
}

export type ReorderPayload = { productId: number; orderedIds: number[] };

const reorderSchema = z.object({
  productId: z.coerce.number().int().positive(),
  orderedIds: z
    .array(z.coerce.number().int().positive())
    .min(1)
    .max(MAX_PRODUCT_PHOTOS),
});

export function validateReorderPayload(raw: {
  productId?: unknown;
  orderedIds?: unknown;
}): { ok: true; value: ReorderPayload } | { ok: false; errors: { form: string } } {
  const parsed = reorderSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: { form: "No pudimos reordenar las fotos. Probá de nuevo." } };
  }
  return { ok: true, value: parsed.data };
}

/* -------------------------------------------------------------------------- */
/* Database seam                                                               */
/* -------------------------------------------------------------------------- */

export type AdminPhoto = {
  id: number;
  url: string;
  publicId: string | null;
  alt: string;
  position: number;
};

export type AttachPhotoInput = { publicId: string; url: string; alt: string };
export type AttachPhotoResult = { ok: true; photo: AdminPhoto } | { ok: false; message: string };
export type RemovePhotoResult =
  | { ok: true; publicId: string | null }
  | { ok: false; message: string };

export type AdminPhotoStore = {
  list(productId: number): Promise<AdminPhoto[]>;
  attach(productId: number, input: AttachPhotoInput): Promise<AttachPhotoResult>;
  remove(productId: number, imageId: number): Promise<RemovePhotoResult>;
  reorder(productId: number, orderedIds: number[]): Promise<void>;
};

/** Postgres `foreign_key_violation`, raised when the product row is gone. */
const POSTGRES_FOREIGN_KEY_VIOLATION = "23503";

function isForeignKeyViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === POSTGRES_FOREIGN_KEY_VIOLATION
  );
}

function toAdminPhoto(row: ProductImage): AdminPhoto {
  return {
    id: row.id,
    url: row.url,
    publicId: row.publicId,
    alt: row.alt,
    position: row.position,
  };
}

/**
 * Builds the photo operations the panel uses, on the database it is given.
 * Pages and server actions pass `getDb()`; tests pass the local database.
 */
export function createAdminPhotoStore(db: Database): AdminPhotoStore {
  function positionsOf(productId: number) {
    return db
      .select({ id: productImages.id, position: productImages.position })
      .from(productImages)
      .where(eq(productImages.productId, productId));
  }

  async function renumber(productId: number): Promise<void> {
    const normalized = normalizePositions(await positionsOf(productId));
    if (normalized.length === 0) return;

    await db.transaction(async (tx) => {
      for (const row of normalized) {
        await tx
          .update(productImages)
          .set({ position: row.position })
          .where(eq(productImages.id, row.id));
      }
    });
  }

  return {
    async list(productId) {
      const rows = await db.query.productImages.findMany({
        where: eq(productImages.productId, productId),
        orderBy: [asc(productImages.position), asc(productImages.id)],
      });
      return rows.map(toAdminPhoto);
    },

    async attach(productId, input) {
      const existing = await positionsOf(productId);
      if (!canAttachPhoto(existing.length)) return { ok: false, message: PHOTO_LIMIT_MESSAGE };

      try {
        const [row] = await db
          .insert(productImages)
          .values({
            productId,
            url: input.url,
            publicId: input.publicId,
            alt: input.alt,
            position: existing.length,
          })
          .returning();

        return { ok: true, photo: toAdminPhoto(row) };
      } catch (error) {
        if (isForeignKeyViolation(error)) {
          return { ok: false, message: "No encontramos ese producto." };
        }
        console.error("No se pudo guardar la foto", error);
        return { ok: false, message: "No pudimos guardar la foto. Probá de nuevo." };
      }
    },

    async remove(productId, imageId) {
      const [row] = await db
        .delete(productImages)
        .where(and(eq(productImages.id, imageId), eq(productImages.productId, productId)))
        .returning();

      if (!row) return { ok: false, message: "No encontramos esa foto." };

      await renumber(productId);
      return { ok: true, publicId: row.publicId };
    },

    async reorder(productId, orderedIds) {
      const existing = await positionsOf(productId);
      if (!isCompleteReorder(orderedIds, existing.map((row) => row.id))) return;

      await db.transaction(async (tx) => {
        for (const [index, id] of orderedIds.entries()) {
          await tx
            .update(productImages)
            .set({ position: index })
            .where(and(eq(productImages.id, id), eq(productImages.productId, productId)));
        }
      });
    },
  };
}
