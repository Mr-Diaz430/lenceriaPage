"use client";

import Link from "next/link";
import { BagIcon } from "@/components/ui/icons";
import { useCart } from "@/components/cart/CartProvider";

export function CartButton() {
  const { count, ready } = useCart();
  const label = count === 1 ? "1 producto en el carrito" : `${count} productos en el carrito`;

  return (
    <Link
      href="/carrito"
      aria-label={ready ? `Carrito: ${label}` : "Carrito"}
      className="relative inline-flex size-11 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-blush hover:text-ink"
    >
      <BagIcon className="size-5" />
      {ready && count > 0 ? (
        <span className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-gold text-[0.625rem] font-medium text-bone">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
