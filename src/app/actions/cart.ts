"use server";

import { sanitizeCart, type CartLine } from "@/lib/cart";
import { resolveCartLines, type ResolvedCart } from "@/lib/cart-pricing";

/** Prices, stock and availability for what the browser currently holds. */
export async function resolveCartAction(lines: CartLine[]): Promise<ResolvedCart> {
  return resolveCartLines(sanitizeCart(lines));
}
