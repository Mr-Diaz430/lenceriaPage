import { describe, expect, it } from "vitest";
import { findVariant, firstAvailable, sizesForColor, variantColors } from "./variants";

const rows = [
  { size: "M", color: "Rosa", stock: 0, isActive: true },
  { size: "S", color: "Rosa", stock: 2, isActive: true },
  { size: "S", color: "Negro", stock: 4, isActive: false },
  { size: "L", color: "Rosa", stock: 1, isActive: true },
];

describe("variantColors", () => {
  it("lists each colorway once, in catalogue order", () => {
    expect(variantColors(rows)).toEqual(["Rosa", "Negro"]);
  });

  it("keeps a null colorway for single-color products", () => {
    expect(variantColors([{ size: "S", color: null, stock: 1, isActive: true }])).toEqual([null]);
  });
});

describe("sizesForColor", () => {
  it("sorts the sizes of the chosen colorway", () => {
    expect(sizesForColor(rows, "Rosa")).toEqual(["S", "M", "L"]);
    expect(sizesForColor(rows, "Negro")).toEqual(["S"]);
    expect(sizesForColor(rows, "Beige")).toEqual([]);
  });
});

describe("firstAvailable", () => {
  it("skips sold out and paused combinations", () => {
    expect(firstAvailable(rows)).toEqual({ color: "Rosa", size: "S" });
  });

  it("returns null when nothing can be bought", () => {
    expect(firstAvailable([{ size: "S", color: null, stock: 0, isActive: true }])).toBeNull();
  });
});

describe("findVariant", () => {
  it("matches color and size together", () => {
    expect(findVariant(rows, "Rosa", "L")?.stock).toBe(1);
    expect(findVariant(rows, "Negro", "L")).toBeUndefined();
  });
});
