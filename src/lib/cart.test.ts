import { describe, expect, it } from "vitest";
import {
  MAX_QUANTITY_PER_LINE,
  addLine,
  cartCount,
  parseStoredCart,
  removeLine,
  setLineQuantity,
} from "./cart";

describe("parseStoredCart", () => {
  it("returns an empty cart for missing or broken storage", () => {
    expect(parseStoredCart(null)).toEqual([]);
    expect(parseStoredCart("not json")).toEqual([]);
    expect(parseStoredCart('{"variantId":1}')).toEqual([]);
  });

  it("drops entries that are not a positive integer variant and quantity", () => {
    const raw = JSON.stringify([
      { variantId: 3, quantity: 2 },
      { variantId: "3", quantity: 1 },
      { variantId: 4, quantity: 0 },
      { variantId: 5, quantity: 1.5 },
      null,
    ]);
    expect(parseStoredCart(raw)).toEqual([{ variantId: 3, quantity: 2 }]);
  });

  it("merges duplicated variants instead of showing the line twice", () => {
    const raw = JSON.stringify([
      { variantId: 7, quantity: 2 },
      { variantId: 7, quantity: 3 },
    ]);
    expect(parseStoredCart(raw)).toEqual([{ variantId: 7, quantity: 5 }]);
  });
});

describe("addLine", () => {
  it("adds a new line and accumulates an existing one", () => {
    const once = addLine([], 9);
    expect(once).toEqual([{ variantId: 9, quantity: 1 }]);
    expect(addLine(once, 9, 2)).toEqual([{ variantId: 9, quantity: 3 }]);
  });

  it("caps a line at the provisional maximum", () => {
    expect(addLine([], 9, MAX_QUANTITY_PER_LINE + 5)).toEqual([
      { variantId: 9, quantity: MAX_QUANTITY_PER_LINE },
    ]);
  });
});

describe("setLineQuantity", () => {
  it("removes the line when the quantity reaches zero", () => {
    expect(setLineQuantity([{ variantId: 9, quantity: 2 }], 9, 0)).toEqual([]);
  });

  it("updates only the targeted line", () => {
    const lines = [
      { variantId: 9, quantity: 1 },
      { variantId: 10, quantity: 4 },
    ];
    expect(setLineQuantity(lines, 10, 2)).toEqual([
      { variantId: 9, quantity: 1 },
      { variantId: 10, quantity: 2 },
    ]);
  });
});

describe("removeLine and cartCount", () => {
  it("removes a line and counts the remaining units", () => {
    const lines = [
      { variantId: 9, quantity: 2 },
      { variantId: 10, quantity: 3 },
    ];
    expect(cartCount(lines)).toBe(5);
    expect(removeLine(lines, 9)).toEqual([{ variantId: 10, quantity: 3 }]);
  });
});
