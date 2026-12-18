import type { Variant } from "@/db/schema";

const LETTER_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

/**
 * Sorts sizes the way a shopper reads them: letters in garment order first, then
 * numeric sizes (bra bands) ascending.
 */
export function compareSizes(a: string, b: string): number {
  const letterA = LETTER_SIZES.indexOf(a.toUpperCase());
  const letterB = LETTER_SIZES.indexOf(b.toUpperCase());
  if (letterA !== -1 && letterB !== -1) return letterA - letterB;
  if (letterA !== -1) return -1;
  if (letterB !== -1) return 1;

  const numberA = Number(a);
  const numberB = Number(b);
  const bothNumeric = a.trim() !== "" && b.trim() !== "" && Number.isFinite(numberA) && Number.isFinite(numberB);
  if (bothNumeric) return numberA - numberB;

  return a.localeCompare(b, "es");
}

/** A variant is buyable only while it is offered and has stock. */
export function isVariantAvailable(variant: Pick<Variant, "isActive" | "stock">): boolean {
  return variant.isActive && variant.stock > 0;
}

export function availableSizes(variants: Array<Pick<Variant, "size" | "isActive" | "stock">>): string[] {
  const sizes = new Set(variants.filter(isVariantAvailable).map((variant) => variant.size));
  return [...sizes].sort(compareSizes);
}

export function isSoldOut(variants: Array<Pick<Variant, "isActive" | "stock">>): boolean {
  return !variants.some(isVariantAvailable);
}
