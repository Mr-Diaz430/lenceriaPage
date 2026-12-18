"use client";

import { useRef, useState, useTransition } from "react";
import {
  attachPhotoAction,
  removePhotoAction,
  reorderPhotosAction,
  signPhotoUploadAction,
} from "@/app/actions/admin-photos";
import { Button } from "@/components/ui/Button";
import {
  MAX_PRODUCT_PHOTOS,
  PHOTO_LIMIT_MESSAGE,
  planPhotoCrop,
  type AdminPhoto,
} from "@/lib/admin-photos";
import { cn } from "@/lib/cn";

/** Kept modest on purpose: the free plan rewards small files over fidelity (S8). */
const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.85;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("No pudimos convertir la foto."));
      },
      type,
      quality,
    );
  });
}

/**
 * Crops and downscales one phone photo to the 4:5 / 1200px target (S8) before
 * it leaves the device. WebP is preferred; a browser without WebP encoding gets
 * a JPEG instead, so the upload never fails on format.
 */
async function preparePhoto(file: File): Promise<{ blob: Blob; name: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("No pudimos leer esa foto. Probá con otra imagen.");
  }

  try {
    const plan = planPhotoCrop(bitmap.width, bitmap.height);
    if (!plan) throw new Error("La foto no tiene un tamaño válido.");

    const canvas = document.createElement("canvas");
    canvas.width = plan.output.width;
    canvas.height = plan.output.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No pudimos preparar la foto.");

    context.drawImage(
      bitmap,
      plan.crop.left,
      plan.crop.top,
      plan.crop.width,
      plan.crop.height,
      0,
      0,
      plan.output.width,
      plan.output.height,
    );

    const baseName = file.name.replace(/\.[^.]+$/, "") || "foto";
    const webp = await canvasToBlob(canvas, "image/webp", WEBP_QUALITY);
    if (webp.type === "image/webp") return { blob: webp, name: `${baseName}.webp` };

    const jpeg = await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
    return { blob: jpeg, name: `${baseName}.jpg` };
  } finally {
    bitmap.close();
  }
}

/** Uploads the prepared file straight to Cloudinary with the server signature (L3-b). */
async function uploadPhoto(file: File, productId: number): Promise<string> {
  const signed = await signPhotoUploadAction(productId);
  if (!signed.ok) throw new Error(signed.error);
  const { upload } = signed;

  const prepared = await preparePhoto(file);
  const body = new FormData();
  body.append("file", prepared.blob, prepared.name);
  body.append("api_key", upload.apiKey);
  body.append("timestamp", String(upload.timestamp));
  body.append("folder", upload.folder);
  body.append("signature", upload.signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${upload.cloudName}/image/upload`,
    { method: "POST", body },
  );
  if (!response.ok) throw new Error("No pudimos subir la foto a la nube.");

  const result = (await response.json()) as { public_id?: unknown };
  if (typeof result.public_id !== "string" || result.public_id.length === 0) {
    throw new Error("La nube no devolvió la foto.");
  }
  return result.public_id;
}

type Notice = { tone: "ok" | "error"; text: string };

/**
 * Photo manager for one product (T5, S4, S8): pick one or more photos from the
 * phone, see them as ordered thumbnails, move them up or down and delete one
 * with confirmation. It mirrors the five-photo limit on the server, but shows it
 * here first so the button tells her why before she taps.
 */
export function ProductPhotos({
  productId,
  productName,
  photos,
}: {
  productId: number;
  productName: string;
  photos: AdminPhoto[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const ordered = [...photos].sort((a, b) => a.position - b.position || a.id - b.id);
  const full = ordered.length >= MAX_PRODUCT_PHOTOS;

  function handleFiles(fileList: FileList | null): void {
    if (!fileList || fileList.length === 0) return;

    const available = MAX_PRODUCT_PHOTOS - ordered.length;
    if (available <= 0) {
      setNotice({ tone: "error", text: PHOTO_LIMIT_MESSAGE });
      return;
    }
    const files = Array.from(fileList).slice(0, available);

    startTransition(async () => {
      setNotice(null);
      let uploaded = 0;

      for (const [index, file] of files.entries()) {
        setProgress(`Subiendo foto ${index + 1} de ${files.length}…`);
        try {
          const publicId = await uploadPhoto(file, productId);
          const attached = await attachPhotoAction({ productId, publicId, alt: productName });
          if (!attached.ok) throw new Error(attached.error);
          uploaded += 1;
        } catch (error) {
          setProgress(null);
          setNotice({
            tone: "error",
            text: error instanceof Error ? error.message : "No pudimos subir la foto.",
          });
          return;
        }
      }

      setProgress(null);
      setNotice({
        tone: "ok",
        text: uploaded === 1 ? "Subimos la foto." : `Subimos ${uploaded} fotos.`,
      });
    });
  }

  function move(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;

    const ids = ordered.map((photo) => photo.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];

    startTransition(async () => {
      setNotice(null);
      const result = await reorderPhotosAction({ productId, orderedIds: ids });
      if (!result.ok) setNotice({ tone: "error", text: result.error });
    });
  }

  function remove(photo: AdminPhoto): void {
    if (!window.confirm("¿Borrar esta foto? No se puede deshacer.")) return;

    startTransition(async () => {
      setNotice(null);
      const result = await removePhotoAction({ productId, imageId: photo.id });
      if (!result.ok) setNotice({ tone: "error", text: result.error });
    });
  }

  return (
    <section className="space-y-4 rounded-3xl border border-line bg-cream/40 p-4">
      <div className="space-y-1">
        <h2 className="text-lg">Fotos</h2>
        <p className="text-sm text-ink-soft">
          Hasta {MAX_PRODUCT_PHOTOS} fotos. Se recortan en vertical y se achican solas antes de
          subirlas.
        </p>
      </div>

      {ordered.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3">
          {ordered.map((photo, index) => (
            <li
              key={photo.id}
              className="space-y-2 rounded-2xl border border-line bg-white/70 p-2"
            >
              <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.alt || productName}
                  className="size-full object-cover"
                />
                <span className="absolute top-2 left-2 rounded-full bg-ink/70 px-2 py-0.5 text-xs text-bone">
                  {index + 1}
                </span>
              </div>

              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => move(index, -1)}
                  disabled={pending || index === 0}
                  aria-label="Mover la foto hacia arriba"
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => move(index, 1)}
                  disabled={pending || index === ordered.length - 1}
                  aria-label="Mover la foto hacia abajo"
                >
                  ↓
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="flex-1"
                  onClick={() => remove(photo)}
                  disabled={pending}
                  aria-label="Borrar la foto"
                >
                  Borrar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-white/70 px-4 py-6 text-center text-sm text-ink-soft">
          Todavía no hay fotos. Subí la primera.
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <Button
        type="button"
        size="lg"
        className="w-full"
        onClick={() => inputRef.current?.click()}
        disabled={pending || full}
      >
        {progress ?? "Subir fotos"}
      </Button>

      {full ? <p className="text-sm text-ink-soft">{PHOTO_LIMIT_MESSAGE}</p> : null}

      {notice ? (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={cn(
            "rounded-2xl px-4 py-3 text-sm",
            notice.tone === "error" ? "bg-blush text-rose-deep" : "bg-cream text-ink-soft",
          )}
        >
          {notice.text}
        </p>
      ) : null}
    </section>
  );
}
