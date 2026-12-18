import { describe, expect, it } from "vitest";
import { availableSizes, compareSizes, isSoldOut, isVariantAvailable } from "./sizes";

const variant = (size: string, stock = 2, isActive = true) => ({ size, stock, isActive });

describe("compareSizes", () => {
  it("orders garment letters from smallest to largest", () => {
    expect(["L", "XS", "M", "S"].sort(compareSizes)).toEqual(["XS", "S", "M", "L"]);
  });

  it("orders numeric sizes ascending", () => {
    expect(["100", "90", "85"].sort(compareSizes)).toEqual(["85", "90", "100"]);
  });

  it("keeps letters before numbers so the filter reads consistently", () => {
    expect(["90", "M", "XS"].sort(compareSizes)).toEqual(["XS", "M", "90"]);
  });
});

describe("availableSizes", () => {
  it("drops sold out and paused variants", () => {
    const sizes = availableSizes([variant("S"), variant("M", 0), variant("L", 5, false), variant("XS")]);
    expect(sizes).toEqual(["XS", "S"]);
  });
});

describe("isSoldOut", () => {
  it("is true only when nothing can be bought", () => {
    expect(isSoldOut([variant("S", 0), variant("M", 0, false)])).toBe(true);
    expect(isSoldOut([variant("S", 0), variant("M", 1)])).toBe(false);
    expect(isSoldOut([])).toBe(true);
  });
});

describe("isVariantAvailable", () => {
  it("needs both an active variant and stock", () => {
    expect(isVariantAvailable({ isActive: true, stock: 1 })).toBe(true);
    expect(isVariantAvailable({ isActive: true, stock: 0 })).toBe(false);
    expect(isVariantAvailable({ isActive: false, stock: 9 })).toBe(false);
  });
});
