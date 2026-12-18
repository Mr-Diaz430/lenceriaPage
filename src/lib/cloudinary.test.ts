import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  PRODUCT_PHOTOS_FOLDER,
  buildDestroyRequest,
  buildImageUrl,
  buildSignedUpload,
  buildUploadSignature,
  destroyCloudinaryImage,
} from "./cloudinary";

const ENV_NAMES = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
] as const;

type EnvName = (typeof ENV_NAMES)[number];

const ORIGINAL_ENV = new Map<EnvName, string | undefined>();

beforeEach(() => {
  for (const name of ENV_NAMES) {
    if (!ORIGINAL_ENV.has(name)) ORIGINAL_ENV.set(name, process.env[name]);
  }
  process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
  process.env.CLOUDINARY_API_KEY = "test-key";
  process.env.CLOUDINARY_API_SECRET = "fake-secret";
});

afterEach(() => {
  for (const name of ENV_NAMES) {
    const original = ORIGINAL_ENV.get(name);
    if (original === undefined) delete process.env[name];
    else process.env[name] = original;
  }
});

describe("buildImageUrl", () => {
  it("builds a delivery URL on the configured cloud with the optimization segment", () => {
    const url = buildImageUrl("productos/foto-1");
    expect(url).toBe(
      "https://res.cloudinary.com/test-cloud/image/upload/f_auto,q_auto,w_1200,c_limit/productos/foto-1",
    );
    expect(url).toContain("/f_auto,q_auto,w_1200,c_limit/");
  });

  it("takes the cloud name from the environment instead of hardcoding it", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "otra-cloud";
    expect(buildImageUrl("a/b")).toContain("res.cloudinary.com/otra-cloud/");
  });
});

describe("buildUploadSignature", () => {
  it("is deterministic for fixed input and signs the sorted params with the secret", () => {
    const params = {
      timestamp: 1_700_000_000,
      folder: "productos",
      public_id: "foto-1",
    };
    const signature = buildUploadSignature(params, "fake-secret");
    expect(signature).toBe("426966b0fc2abf7c5c511481216a4538d78b228c");
    expect(buildUploadSignature(params, "fake-secret")).toBe(signature);
  });

  it("does not depend on the order the params were inserted in", () => {
    const first = buildUploadSignature({ timestamp: 1, folder: "x" }, "fake-secret");
    const second = buildUploadSignature({ folder: "x", timestamp: 1 }, "fake-secret");
    expect(first).toBe(second);
  });

  it("changes when the secret changes", () => {
    const params = { timestamp: 1_700_000_000 };
    expect(buildUploadSignature(params, "fake-secret")).not.toBe(
      buildUploadSignature(params, "otro-secret"),
    );
  });
});

describe("buildSignedUpload", () => {
  it("returns only the public values the browser needs, signed over folder and timestamp", () => {
    const upload = buildSignedUpload(1_700_000_000_000);
    expect(upload).toEqual({
      cloudName: "test-cloud",
      apiKey: "test-key",
      timestamp: 1_700_000_000,
      folder: PRODUCT_PHOTOS_FOLDER,
      signature: buildUploadSignature(
        { folder: PRODUCT_PHOTOS_FOLDER, timestamp: 1_700_000_000 },
        "fake-secret",
      ),
    });
  });

  it("never carries the API secret in the payload the browser receives", () => {
    const upload = buildSignedUpload();
    expect(JSON.stringify(upload)).not.toContain("fake-secret");
    expect(Object.keys(upload).sort()).toEqual(
      ["apiKey", "cloudName", "folder", "signature", "timestamp"].sort(),
    );
  });
});

describe("buildDestroyRequest", () => {
  it("signs the destroy with the public id and the timestamp", () => {
    const request = buildDestroyRequest("productos/foto-1", 1_700_000_000_000);
    expect(request.url).toBe("https://api.cloudinary.com/v1_1/test-cloud/image/destroy");
    expect(request.body).toEqual({
      public_id: "productos/foto-1",
      api_key: "test-key",
      timestamp: "1700000000",
      signature: buildUploadSignature(
        { public_id: "productos/foto-1", timestamp: 1_700_000_000 },
        "fake-secret",
      ),
    });
  });
});

describe("destroyCloudinaryImage", () => {
  it("posts the signed payload and reports success", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const fakeFetch = (async (url: string, init: { body: unknown }) => {
      calls.push({ url, body: init.body });
      return { ok: true } as Response;
    }) as unknown as typeof fetch;

    expect(await destroyCloudinaryImage("productos/foto-1", fakeFetch)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/image/destroy");
    expect(calls[0].body).toBeInstanceOf(URLSearchParams);
  });

  it("reports failure when Cloudinary answers with an error", async () => {
    const fakeFetch = (async () => ({ ok: false })) as unknown as typeof fetch;
    expect(await destroyCloudinaryImage("productos/foto-1", fakeFetch)).toBe(false);
  });

  it("stays best-effort and returns false when the network fails", async () => {
    const failing = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await destroyCloudinaryImage("productos/foto-1", failing)).toBe(false);
  });

  it("returns false instead of throwing when the cloud is not configured", async () => {
    delete process.env.CLOUDINARY_API_KEY;
    const neverCalled = (async () => {
      throw new Error("must not be called");
    }) as unknown as typeof fetch;
    expect(await destroyCloudinaryImage("productos/foto-1", neverCalled)).toBe(false);
  });
});
