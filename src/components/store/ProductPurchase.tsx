"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { ProductDetail } from "@/lib/catalog";
import {
  firstAvailable,
  isCombinationAvailable,
  sizesForColor,
  variantColors,
} from "@/lib/variants";

const CHIP =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-full border px-4 text-sm tracking-wide transition-colors";
const CHIP_IDLE = "border-line bg-white/60 text-ink hover:border-ink/35";
const CHIP_ACTIVE = "border-ink bg-ink text-bone";
const CHIP_SOLD_OUT =
  "cursor-not-allowed border-dashed border-line bg-white/40 text-ink-soft/45 line-through hover:border-line";

function chipClass(active: boolean, soldOut: boolean): string {
  if (soldOut) return cn(CHIP, CHIP_SOLD_OUT);
  return cn(CHIP, active ? CHIP_ACTIVE : CHIP_IDLE);
}

/** The first size a shopper can actually buy in a colorway, or "" when none is. */
function firstAvailableSize(
  variants: ProductDetail["variants"],
  color: string | null,
): string {
  return (
    sizesForColor(variants, color).find((size) =>
      isCombinationAvailable(variants, color, size),
    ) ?? ""
  );
}

export function ProductPurchase({ product }: { product: ProductDetail }) {
  const { add } = useCart();
  const { variants } = product;

  const colors = variantColors(variants);
  const initial = firstAvailable(variants);
  const [color, setColor] = useState<string | null>(initial?.color ?? colors[0] ?? null);
  const [size, setSize] = useState(initial?.size ?? "");
  const [added, setAdded] = useState(false);

  const sizes = sizesForColor(variants, color);
  // The cart adds by identifier, so the chosen combination needs its own row; whether it
  // can be bought stays decided by the shared availability rule.
  const variant = variants.find(
    (candidate) => candidate.color === color && candidate.size === size,
  );
  const canBuy = isCombinationAvailable(variants, color, size);
  // A single unnamed colorway has nothing to choose, so the chips stay hidden.
  const offerColors = colors.length > 1 || colors[0] !== null;

  function selectColor(nextColor: string | null) {
    setColor(nextColor);
    setSize(firstAvailableSize(variants, nextColor));
    setAdded(false);
  }

  function selectSize(nextSize: string) {
    setSize(nextSize);
    setAdded(false);
  }

  function addToCart() {
    if (!variant) return;
    add(variant.id);
    setAdded(true);
  }

  return (
    <div className="space-y-5">
      {offerColors ? (
        <fieldset className="space-y-2">
          <legend className="eyebrow">Color</legend>
          <div className="flex flex-wrap gap-2">
            {colors.map((option) => (
              <button
                key={option ?? "unico"}
                type="button"
                aria-pressed={option === color}
                onClick={() => selectColor(option)}
                className={chipClass(option === color, false)}
              >
                {option ?? "Único"}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {sizes.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="eyebrow">Talle</legend>
          <div className="flex flex-wrap gap-2">
            {sizes.map((option) => {
              const soldOut = !isCombinationAvailable(variants, color, option);
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === size}
                  disabled={soldOut}
                  onClick={() => selectSize(option)}
                  className={chipClass(option === size, soldOut)}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}

      <div className="space-y-2">
        <Button size="lg" className="w-full" disabled={!canBuy} onClick={addToCart}>
          Agregar al carrito
        </Button>
        {product.soldOut ? <p className="text-sm text-ink-soft">Agotado por ahora</p> : null}
        {added ? (
          <p role="status" className="text-sm text-ink-soft">
            ¡Listo, ya está en tu carrito!{" "}
            <Link href="/carrito" className="underline underline-offset-4 hover:text-ink">
              Ver carrito
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
