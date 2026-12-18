import { describe, expect, it } from "vitest";
import {
  MAX_PRODUCT_PHOTOS,
  PHOTO_TARGET_WIDTH,
  canAttachPhoto,
  deriveStoredPhoto,
  isCompleteReorder,
  isInsideFolder,
  normalizePositions,
  planPhotoCrop,
  validateAttachPayload,
  validateRemovePayload,
  validateReorderPayload,
} from "./admin-photos";

/** The one folder every product photo lives in (T5). */
const FOLDER = "productos";

const deliveryUrl = (publicId: string) =>
  `https://res.cloudinary.com/test-cloud/image/upload/f_auto,q_auto,w_1200,c_limit/${publicId}`;

describe("planPhotoCrop", () => {
  it("crops a tall portrait to 4:5 from the centre without upscaling", () => {
    expect(planPhotoCrop(1000, 2000)).toEqual({
      crop: { left: 0, top: 375, width: 1000, height: 1250 },
      output: { width: 1000, height: 1250 },
    });
  });

  it("crops a wide landscape to 4:5 from the centre", () => {
    expect(planPhotoCrop(2000, 1000)).toEqual({
      crop: { left: 600, top: 0, width: 800, height: 1000 },
      output: { width: 800, height: 1000 },
    });
  });

  it("keeps an exact 4:5 source untouched", () => {
    expect(planPhotoCrop(1200, 1500)).toEqual({
      crop: { left: 0, top: 0, width: 1200, height: 1500 },
      output: { width: 1200, height: 1500 },
    });
  });

  it("downscales a large exact 4:5 source to 1200px wide", () => {
    expect(planPhotoCrop(3000, 3750)).toEqual({
      crop: { left: 0, top: 0, width: 3000, height: 3750 },
      output: { width: PHOTO_TARGET_WIDTH, height: 1500 },
    });
  });

  it("caps the output width of a large portrait at 1200px", () => {
    const plan = planPhotoCrop(2400, 6000);
    expect(plan?.crop).toEqual({ left: 0, top: 1500, width: 2400, height: 3000 });
    expect(plan?.output).toEqual({ width: 1200, height: 1500 });
  });

  it("returns null for a source without real pixels", () => {
    expect(planPhotoCrop(0, 100)).toBeNull();
    expect(planPhotoCrop(100, 0)).toBeNull();
    expect(planPhotoCrop(-1, 100)).toBeNull();
    expect(planPhotoCrop(100.5, 100)).toBeNull();
  });
});

describe("isInsideFolder", () => {
  it("accepts identifiers inside the product folder", () => {
    expect(isInsideFolder("productos/foto-1", FOLDER)).toBe(true);
    expect(isInsideFolder("productos/2025/foto-1", FOLDER)).toBe(true);
    expect(isInsideFolder("productos", FOLDER)).toBe(true);
  });

  it("rejects identifiers outside the folder or a look-alike prefix", () => {
    expect(isInsideFolder("otra/foto-1", FOLDER)).toBe(false);
    expect(isInsideFolder("productos-otra/foto-1", FOLDER)).toBe(false);
    expect(isInsideFolder("", FOLDER)).toBe(false);
    expect(isInsideFolder("productos/foto-1", "")).toBe(false);
  });
});

describe("the five-photo limit", () => {
  it("accepts while there is room and rejects at the cap", () => {
    expect(MAX_PRODUCT_PHOTOS).toBe(5);
    for (let count = 0; count < MAX_PRODUCT_PHOTOS; count += 1) {
      expect(canAttachPhoto(count), String(count)).toBe(true);
    }
    expect(canAttachPhoto(MAX_PRODUCT_PHOTOS)).toBe(false);
    expect(canAttachPhoto(MAX_PRODUCT_PHOTOS + 3)).toBe(false);
  });
});

describe("position normalisation", () => {
  it("renumbers rows contiguously after a delete leaves a gap", () => {
    expect(
      normalizePositions([
        { id: 10, position: 0 },
        { id: 12, position: 2 },
        { id: 11, position: 3 },
      ]),
    ).toEqual([
      { id: 10, position: 0 },
      { id: 12, position: 1 },
      { id: 11, position: 2 },
    ]);
  });

  it("keeps the order after a reorder", () => {
    expect(
      normalizePositions([
        { id: 11, position: 0 },
        { id: 10, position: 1 },
      ]),
    ).toEqual([
      { id: 11, position: 0 },
      { id: 10, position: 1 },
    ]);
  });

  it("breaks ties by id so the result is deterministic", () => {
    expect(
      normalizePositions([
        { id: 3, position: 0 },
        { id: 1, position: 0 },
        { id: 2, position: 0 },
      ]),
    ).toEqual([
      { id: 1, position: 0 },
      { id: 2, position: 1 },
      { id: 3, position: 2 },
    ]);
  });
});

describe("isCompleteReorder", () => {
  it("accepts a permutation of every existing id", () => {
    expect(isCompleteReorder([3, 1, 2], [1, 2, 3])).toBe(true);
  });

  it("rejects a missing, extra or repeated id", () => {
    expect(isCompleteReorder([1, 2], [1, 2, 3])).toBe(false);
    expect(isCompleteReorder([1, 2, 3, 4], [1, 2, 3])).toBe(false);
    expect(isCompleteReorder([1, 1, 2], [1, 2, 3])).toBe(false);
    expect(isCompleteReorder([1, 2, 9], [1, 2, 3])).toBe(false);
  });
});

describe("deriveStoredPhoto", () => {
  it("derives the public id and the optimized delivery URL from an upload", () => {
    expect(deriveStoredPhoto({ public_id: "productos/foto-1" }, deliveryUrl, FOLDER)).toEqual({
      publicId: "productos/foto-1",
      url: deliveryUrl("productos/foto-1"),
    });
  });

  it("refuses an identifier outside our folder", () => {
    expect(deriveStoredPhoto({ public_id: "otra/foto-1" }, deliveryUrl, FOLDER)).toBeNull();
  });
});

describe("validateAttachPayload", () => {
  it("accepts a payload and normalises the alt text", () => {
    expect(
      validateAttachPayload({ productId: "7", publicId: "productos/foto-1", alt: "  Frente  " }),
    ).toEqual({
      ok: true,
      value: { productId: 7, publicId: "productos/foto-1", alt: "Frente" },
    });
  });

  it("rejects a missing product or public id", () => {
    expect(validateAttachPayload({ productId: "0", publicId: "productos/foto-1" }).ok).toBe(false);
    expect(validateAttachPayload({ productId: "7", publicId: "   " }).ok).toBe(false);
  });
});

describe("validateRemovePayload", () => {
  it("accepts two positive ids and rejects nonsense", () => {
    expect(validateRemovePayload({ productId: "7", imageId: "3" })).toEqual({
      ok: true,
      value: { productId: 7, imageId: 3 },
    });
    expect(validateRemovePayload({ productId: "7", imageId: "0" }).ok).toBe(false);
    expect(validateRemovePayload({ productId: null, imageId: "3" }).ok).toBe(false);
  });
});

describe("validateReorderPayload", () => {
  it("accepts a bounded list of positive ids", () => {
    expect(validateReorderPayload({ productId: "7", orderedIds: ["3", "1", "2"] })).toEqual({
      ok: true,
      value: { productId: 7, orderedIds: [3, 1, 2] },
    });
  });

  it("rejects an empty, oversized or malformed list", () => {
    expect(validateReorderPayload({ productId: "7", orderedIds: [] }).ok).toBe(false);
    expect(
      validateReorderPayload({ productId: "7", orderedIds: [1, 2, 3, 4, 5, 6] }).ok,
    ).toBe(false);
    expect(validateReorderPayload({ productId: "7", orderedIds: ["x"] }).ok).toBe(false);
  });
});
