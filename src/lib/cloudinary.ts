import { createHash } from "node:crypto";

/**
 * Server-only guard (S10): the API secret is read here and this module must never
 * run in the browser. Next.js resolves `import "server-only"` internally, but the
 * project ships no extra dependency (S11), so the module stops loudly instead.
 */
if (typeof window !== "undefined") {
  throw new Error("src/lib/cloudinary.ts is server-only and must not run on the client.");
}

/** Reads an environment variable or fails: no Cloudinary value is ever hardcoded (S10). */
function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for Cloudinary.`);
  return value;
}

/** Every product photo lands in this one folder so it can be addressed later (T5). */
export const PRODUCT_PHOTOS_FOLDER = "productos";

/**
 * Delivery URL for an uploaded photo on the configured cloud, optimized for the
 * free plan (S8): `f_auto,q_auto` plus a 1200px width cap inside the 4:5 crop.
 * This stays the single owner of the delivery transformation: every URL the
 * panel stores or the storefront renders comes from here.
 */
export function buildImageUrl(publicId: string): string {
  return `https://res.cloudinary.com/${requiredEnv("CLOUDINARY_CLOUD_NAME")}/image/upload/f_auto,q_auto,w_1200,c_limit/${publicId}`;
}

export type UploadParams = Record<string, string | number>;

/**
 * Cloudinary's signed-upload recipe (L3-b): SHA-1 over the params sorted by name
 * and joined as `key=value&…`, with the API secret appended. Pure and
 * deterministic so tests can pass a fake secret; the real secret is read from the
 * environment only and never sent to the browser.
 */
export function buildUploadSignature(
  params: UploadParams,
  apiSecret: string = requiredEnv("CLOUDINARY_API_SECRET"),
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

/**
 * The public values the browser needs to upload a file straight to Cloudinary
 * (L3-b). It carries the cloud name, the public API key, the timestamp, the
 * folder and the signature; the API secret is never part of it (S10).
 */
export type SignedUpload = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
};

/**
 * Mints a signed direct upload for one product photo (S4, L3-b): the timestamp
 * and the folder are the signed parameters, so the browser can only upload into
 * our folder and cannot forge the request.
 */
export function buildSignedUpload(now: number = Date.now()): SignedUpload {
  const folder = PRODUCT_PHOTOS_FOLDER;
  const timestamp = Math.floor(now / 1000);
  const signature = buildUploadSignature({ folder, timestamp });

  return {
    cloudName: requiredEnv("CLOUDINARY_CLOUD_NAME"),
    apiKey: requiredEnv("CLOUDINARY_API_KEY"),
    timestamp,
    folder,
    signature,
  };
}

/** A signed Cloudinary destroy, split from the network call so tests stay offline. */
export type DestroyRequest = { url: string; body: Record<string, string> };

/**
 * Builds the signed `image/destroy` request for a photo we are deleting
 * (L3-b): the public id and the timestamp are signed with the API secret.
 */
export function buildDestroyRequest(publicId: string, now: number = Date.now()): DestroyRequest {
  const cloudName = requiredEnv("CLOUDINARY_CLOUD_NAME");
  const apiKey = requiredEnv("CLOUDINARY_API_KEY");
  const timestamp = Math.floor(now / 1000);
  const signature = buildUploadSignature({ public_id: publicId, timestamp });

  return {
    url: `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
    body: {
      public_id: publicId,
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
    },
  };
}

/**
 * Best-effort delete (L3-b): removing a photo from the panel also removes it
 * from Cloudinary, but a missing credential or a network failure never blocks
 * the row delete — it just returns `false`. The `fetch` is injectable so tests
 * never touch the network.
 */
export async function destroyCloudinaryImage(
  publicId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const request = buildDestroyRequest(publicId);
    const response = await fetchImpl(request.url, {
      method: "POST",
      body: new URLSearchParams(request.body),
    });
    return response.ok;
  } catch {
    return false;
  }
}
