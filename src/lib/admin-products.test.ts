import { describe, expect, it } from "vitest";
import {
  LOW_STOCK_THRESHOLD,
  centsToPesoText,
  classifyStock,
  findDuplicateVariant,
  hasDuplicateVariant,
  parsePesosToCents,
  selectFirstPhotos,
  slugify,
  stockSummary,
  stockUnits,
  validateProductWrite,
  validateStock,
  validateVariantWrite,
} from "./admin-products";

describe("slugify", () => {
  it("builds a readable slug from a product name", () => {
    expect(slugify("Conjunto de encaje Rosa")).toBe("conjunto-de-encaje-rosa");
  });

  it("drops accents so the link stays plain", () => {
    expect(slugify("Corpiño Ñandú")).toBe("corpino-nandu");
  });

  it("collapses spacing and punctuation into single dashes", () => {
    expect(slugify("  Bombacha  100% algodón  ")).toBe("bombacha-100-algodon");
  });

  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("   ")).toBe("");
    expect(slugify("¡!")).toBe("");
  });

  it("caps the slug at the schema length without a trailing dash", () => {
    const slug = slugify("a".repeat(200));
    expect(slug.length).toBeLessThanOrEqual(96);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("parsePesosToCents", () => {
  it("reads the peso formats the owner writes", () => {
    expect(parsePesosToCents("12.500")).toBe(1_250_000);
    expect(parsePesosToCents("12500")).toBe(1_250_000);
    expect(parsePesosToCents("12.500,50")).toBe(1_250_050);
    expect(parsePesosToCents("$ 1.234.567")).toBe(123_456_700);
    expect(parsePesosToCents("0")).toBe(0);
  });

  it("rejects nonsense instead of guessing a price", () => {
    for (const value of ["", "   ", "abc", "12,34,56", "12.500.00", "-100", "1.2.3", "12,345"]) {
      expect(parsePesosToCents(value), value).toBeNull();
    }
  });

  it("round-trips through the editor text", () => {
    expect(centsToPesoText(1_250_000)).toBe("12.500");
    expect(centsToPesoText(1_250_050)).toBe("12.500,50");
    expect(parsePesosToCents(centsToPesoText(690_000))).toBe(690_000);
  });
});

describe("validateStock", () => {
  it("keeps whole numbers inside the allowed range", () => {
    expect(validateStock(0)).toBe(0);
    expect(validateStock(999)).toBe(999);
    expect(validateStock("7")).toBe(7);
    expect(validateStock(" 12 ")).toBe(12);
  });

  it("rejects anything outside 0..999", () => {
    for (const value of [-1, 1000, 1.5, "abc", "", null, undefined, "3,5"]) {
      expect(validateStock(value), String(value)).toBeNull();
    }
  });
});

describe("classifyStock", () => {
  it("flags an empty shelf and a low one, threshold " + LOW_STOCK_THRESHOLD, () => {
    expect(classifyStock(0)).toBe("empty");
    expect(classifyStock(1)).toBe("low");
    expect(classifyStock(LOW_STOCK_THRESHOLD)).toBe("low");
    expect(classifyStock(LOW_STOCK_THRESHOLD + 1)).toBe("ok");
  });
});

describe("stockSummary", () => {
  it("counts the sizes a shopper can actually buy", () => {
    expect(
      stockSummary([
        { size: "S", color: "Rosa", stock: 3, isActive: true },
        { size: "M", color: "Rosa", stock: 0, isActive: true },
        { size: "L", color: "Rosa", stock: 2, isActive: true },
      ]),
    ).toBe("2 de 3 talles con stock");
  });

  it("does not count a paused size as having stock", () => {
    expect(
      stockSummary([
        { size: "S", color: null, stock: 0, isActive: true },
        { size: "S", color: "Rosa", stock: 5, isActive: false },
      ]),
    ).toBe("0 de 1 talles con stock");
  });

  it("says so plainly when no sizes exist yet", () => {
    expect(stockSummary([])).toBe("Sin talles cargados");
  });
});

describe("stockUnits", () => {
  it("adds up the units a shopper can actually buy", () => {
    expect(
      stockUnits([
        { stock: 3, isActive: true },
        { stock: 0, isActive: true },
        { stock: 2, isActive: true },
      ]),
    ).toBe(5);
  });

  it("does not count a paused variant, even when it still has stock (S9)", () => {
    expect(
      stockUnits([
        { stock: 2, isActive: true },
        { stock: 5, isActive: false },
      ]),
    ).toBe(2);
  });

  it("is zero when nothing is offered", () => {
    expect(stockUnits([])).toBe(0);
  });
});

describe("selectFirstPhotos (S14)", () => {
  it("picks the photo with the lowest position", () => {
    const photos = selectFirstPhotos([
      { id: 30, productId: 1, position: 2, url: "https://fotos.test/tercera.jpg", alt: "Tercera" },
      { id: 20, productId: 1, position: 0, url: "https://fotos.test/primera.jpg", alt: "Primera" },
      { id: 10, productId: 1, position: 1, url: "https://fotos.test/segunda.jpg", alt: "Segunda" },
    ]);

    expect(photos.get(1)).toEqual({ url: "https://fotos.test/primera.jpg", alt: "Primera" });
  });

  it("breaks a position tie with the lowest id", () => {
    const photos = selectFirstPhotos([
      { id: 9, productId: 1, position: 0, url: "https://fotos.test/nueva.jpg", alt: "Nueva" },
      { id: 4, productId: 1, position: 0, url: "https://fotos.test/vieja.jpg", alt: "Vieja" },
    ]);

    expect(photos.get(1)).toEqual({ url: "https://fotos.test/vieja.jpg", alt: "Vieja" });
  });

  it("leaves a product without photos out so the caller keeps the placeholder", () => {
    const photos = selectFirstPhotos([
      { id: 1, productId: 1, position: 0, url: "https://fotos.test/unica.jpg", alt: "Única" },
    ]);

    expect(photos.get(1)).toEqual({ url: "https://fotos.test/unica.jpg", alt: "Única" });
    expect(photos.get(2)).toBeUndefined();
  });

  it("resolves the first photo of each product independently", () => {
    const photos = selectFirstPhotos([
      { id: 5, productId: 1, position: 1, url: "https://fotos.test/a1.jpg", alt: "A1" },
      { id: 3, productId: 1, position: 0, url: "https://fotos.test/a0.jpg", alt: "A0" },
      { id: 8, productId: 2, position: 0, url: "https://fotos.test/b0.jpg", alt: "B0" },
    ]);

    expect(photos.get(1)).toEqual({ url: "https://fotos.test/a0.jpg", alt: "A0" });
    expect(photos.get(2)).toEqual({ url: "https://fotos.test/b0.jpg", alt: "B0" });
  });

  it("returns no entries when the products have no photos", () => {
    expect(selectFirstPhotos([]).size).toBe(0);
  });
});

describe("findDuplicateVariant", () => {
  it("matches the schema's size+color uniqueness", () => {
    expect(
      findDuplicateVariant([
        { size: "M", color: "Rosa" },
        { size: "M", color: "Rosa" },
      ]),
    ).toMatchObject({ index: 1, size: "M", color: "Rosa" });
  });

  it("treats a missing color as its own value", () => {
    expect(
      findDuplicateVariant([
        { size: "M", color: null },
        { size: "M", color: null },
      ]),
    ).not.toBeNull();
  });

  it("checks one candidate against a list of existing rows", () => {
    expect(
      hasDuplicateVariant({ size: "m", color: "Rosa" }, [{ size: "M", color: "Rosa" }]),
    ).toBe(true);
    expect(
      hasDuplicateVariant({ size: "M", color: "Rosa" }, [{ size: "M", color: "Blanco" }]),
    ).toBe(false);
  });

  it("ignores case and spacing in the size, and keeps colors apart", () => {
    expect(
      findDuplicateVariant([
        { size: "m", color: "Rosa" },
        { size: " M ", color: "Rosa" },
      ]),
    ).not.toBeNull();
    expect(
      findDuplicateVariant([
        { size: "M", color: "Rosa" },
        { size: "M", color: "Blanco" },
      ]),
    ).toBeNull();
  });
});

describe("validateProductWrite", () => {
  const base = {
    name: "Conjunto",
    slug: "conjunto",
    categoryId: 1,
    description: "",
    priceText: "12.500",
    status: "draft",
  };

  it("accepts a filled product and normalises its values", () => {
    const result = validateProductWrite({ ...base, slug: "Conjunto Rosa" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.slug).toBe("conjunto-rosa");
    expect(result.value.priceCents).toBe(1_250_000);
  });

  it("generates the slug from the name when it is left empty", () => {
    const result = validateProductWrite({ ...base, slug: "  " });
    expect(result.ok && result.value.slug).toBe("conjunto");
  });

  it("rejects a nonsense price with a field message", () => {
    const result = validateProductWrite({ ...base, priceText: "muy caro" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.priceText).toBeTruthy();
  });

  it("rejects a zero price with a field message", () => {
    const result = validateProductWrite({ ...base, priceText: "0" });
    expect(result.ok).toBe(false);
  });

  it("rejects a status the panel never offers", () => {
    const result = validateProductWrite({ ...base, status: "publicado" });
    expect(result.ok).toBe(false);
  });

  it("lets an archived product stay archived when it is edited", () => {
    const result = validateProductWrite({ ...base, status: "archived" });
    expect(result.ok && result.value.status).toBe("archived");
  });
});

describe("validateVariantWrite", () => {
  it("normalises the size and reads the quantity", () => {
    const result = validateVariantWrite({ size: " m ", color: " Rosa ", stock: "3", isActive: "on" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ size: "M", color: "Rosa", stock: 3, isActive: true });
  });

  it("turns an empty color into a single colorway", () => {
    const result = validateVariantWrite({ size: "M", color: "", stock: 0, isActive: false });
    expect(result.ok && result.value.color).toBeNull();
    expect(result.ok && result.value.isActive).toBe(false);
  });

  it("rejects a size above the schema length and a bad quantity", () => {
    expect(validateVariantWrite({ size: "x".repeat(17), color: "", stock: 1, isActive: true }).ok).toBe(false);
    expect(validateVariantWrite({ size: "M", color: "", stock: 1000, isActive: true }).ok).toBe(false);
  });
});

