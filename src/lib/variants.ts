import type { Variant } from "@/db/schema";
import { compareSizes, isVariantAvailable } from "@/lib/sizes";

type VariantLike = Pick<Variant, "size" | "color" | "isActive" | "stock">;

/** Colorways in catalogue order, `null` meaning a single unnamed colorway. */
export function variantColors(variants: VariantLike[]): Array<string | null> {
  const colors: Array<string | null> = [];
  for (const { color } of variants) {
    if (!colors.includes(color)) colors.push(color);
  }
  return colors;
}

export function sizesForColor(variants: VariantLike[], color: string | null): string[] {
  const sizes = new Set(
    variants.filter((variant) => variant.color === color).map((variant) => variant.size),
  );
  return [...sizes].sort(compareSizes);
}

export function findVariant(
  variants: VariantLike[],
  color: string | null,
  size: string,
): VariantLike | undefined {
  return variants.find((variant) => variant.color === color && variant.size === size);
}

export function isCombinationAvailable(
  variants: VariantLike[],
  color: string | null,
  size: string,
): boolean {
  const variant = findVariant(variants, color, size);
  return variant ? isVariantAvailable(variant) : false;
}

/** Defaults the picker to something a shopper can actually buy. */
export function firstAvailable(
  variants: VariantLike[],
): { color: string | null; size: string } | null {
  for (const color of variantColors(variants)) {
    for (const size of sizesForColor(variants, color)) {
      if (isCombinationAvailable(variants, color, size)) return { color, size };
    }
  }
  return null;
}
