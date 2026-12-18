import { asc, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { productImages, variants } from "@/db/schema";
import { MAX_QUANTITY_PER_LINE, type CartLine } from "@/lib/cart";
import { isVariantAvailable } from "@/lib/sizes";

export type ResolvedCartLine = {
  variantId: number;
  productSlug: string;
  productName: string;
  size: string;
  color: string | null;
  imageUrl: string | null;
  imageAlt: string;
  unitPriceCents: number;
  quantity: number;
  /** False when the variant was paused, ran out of stock or the product was archived. */
  available: boolean;
  /** How many units the shopper may still buy of this line. */
  maxQuantity: number;
};

export type ResolvedCart = {
  lines: ResolvedCartLine[];
  /** Only counts lines the shopper can actually buy, at a buyable quantity. */
  totalCents: number;
  hasUnavailable: boolean;
};

const EMPTY_CART: ResolvedCart = { lines: [], totalCents: 0, hasUnavailable: false };

/**
 * Turns the identifiers kept in the browser into prices and stock taken from the
 * database. The browser never decides what something costs.
 */
export async function resolveCartLines(cartLines: CartLine[]): Promise<ResolvedCart> {
  if (cartLines.length === 0) return EMPTY_CART;

  const rows = await getDb().query.variants.findMany({
    where: inArray(
      variants.id,
      cartLines.map((line) => line.variantId),
    ),
    with: {
      product: {
        with: { images: { orderBy: [asc(productImages.position)], limit: 1 } },
      },
    },
  });

  const lines = cartLines.flatMap<ResolvedCartLine>((cartLine) => {
    const variant = rows.find((row) => row.id === cartLine.variantId);
    if (!variant) return [];

    const available =
      isVariantAvailable(variant) && variant.product.status === "active";
    const maxQuantity = Math.max(0, Math.min(variant.stock, MAX_QUANTITY_PER_LINE));
    const [image] = variant.product.images;

    return [
      {
        variantId: variant.id,
        productSlug: variant.product.slug,
        productName: variant.product.name,
        size: variant.size,
        color: variant.color,
        imageUrl: image?.url ?? null,
        imageAlt: image?.alt ?? variant.product.name,
        unitPriceCents: variant.product.priceCents,
        quantity: cartLine.quantity,
        available,
        maxQuantity,
      },
    ];
  });

  return {
    lines,
    totalCents: lines.reduce(
      (total, line) =>
        line.available
          ? total + line.unitPriceCents * Math.min(line.quantity, line.maxQuantity)
          : total,
      0,
    ),
    hasUnavailable: lines.some((line) => !line.available),
  };
}
