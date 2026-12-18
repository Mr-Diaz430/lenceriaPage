"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { resolveCartAction } from "@/app/actions/cart";
import { useCart } from "@/components/cart/CartProvider";
import { ProductImage } from "@/components/store/ProductImage";
import { Button, buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import type { ResolvedCart, ResolvedCartLine } from "@/lib/cart-pricing";
import { cn } from "@/lib/cn";
import { formatArs } from "@/lib/money";

const STEPPER_BUTTON =
  "inline-flex size-11 items-center justify-center rounded-full text-lg text-ink-soft transition-colors hover:bg-blush hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

function CartSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1].map((row) => (
        <div key={row} className="h-28 animate-pulse rounded-2xl bg-cream" />
      ))}
    </div>
  );
}

function CartError() {
  return (
    <p className="text-sm text-ink-soft">
      No pudimos actualizar tu carrito. Probá de nuevo en un momento.
    </p>
  );
}

function EmptyCart() {
  return (
    <EmptyState
      title="Tu carrito está vacío"
      description="Mirá el catálogo y elegí tus talles."
      action={
        <Link href="/" className={buttonClass("primary", "lg")}>
          Ver el catálogo
        </Link>
      }
    />
  );
}

function CartLine({
  line,
  onQuantity,
  onRemove,
}: {
  line: ResolvedCartLine;
  onQuantity: (variantId: number, quantity: number) => void;
  onRemove: (variantId: number) => void;
}) {
  const lineTotal = line.unitPriceCents * Math.min(line.quantity, line.maxQuantity);

  return (
    <li className="flex gap-4 rounded-2xl border border-line bg-white/60 p-3 sm:p-4">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-cream">
        {line.imageUrl ? (
          <ProductImage src={line.imageUrl} alt={line.imageAlt} sizes="80px" />
        ) : (
          <span className="flex h-full items-center justify-center text-[0.625rem] tracking-[0.16em] text-ink-soft/50 uppercase">
            Sin foto
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link
              href={`/producto/${line.productSlug}`}
              className="font-display text-lg leading-tight text-ink underline-offset-4 hover:underline"
            >
              {line.productName}
            </Link>
            <p className="text-sm text-ink-soft">
              {line.color ? `${line.size} · ${line.color}` : line.size}
            </p>
          </div>
          <p className="shrink-0 text-sm text-ink tabular-nums">{formatArs(lineTotal)}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-line">
            <button
              type="button"
              aria-label="Restar uno"
              disabled={line.quantity <= 1}
              onClick={() => onQuantity(line.variantId, line.quantity - 1)}
              className={STEPPER_BUTTON}
            >
              −
            </button>
            <span className="min-w-6 text-center text-sm tabular-nums">{line.quantity}</span>
            <button
              type="button"
              aria-label="Sumar uno"
              disabled={line.quantity >= line.maxQuantity}
              onClick={() => onQuantity(line.variantId, line.quantity + 1)}
              className={STEPPER_BUTTON}
            >
              +
            </button>
          </div>

          <Button variant="ghost" onClick={() => onRemove(line.variantId)}>
            Quitar
          </Button>
        </div>

        {line.available ? null : (
          <p className="text-sm text-ink-soft">Ya no está disponible. Quitalo para continuar.</p>
        )}
        {line.quantity > line.maxQuantity ? (
          <p className="text-sm text-ink-soft">Solo quedan {line.maxQuantity}.</p>
        ) : null}
      </div>
    </li>
  );
}

function CartSummary({ cart }: { cart: ResolvedCart }) {
  const blocked = cart.hasUnavailable || cart.totalCents === 0;
  const cta = buttonClass("primary", "lg", "w-full");

  return (
    <aside className="space-y-4 rounded-3xl border border-line bg-white/60 p-5 lg:sticky lg:top-24">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-soft">Subtotal</span>
        <span className="font-display text-2xl text-ink tabular-nums">
          {formatArs(cart.totalCents)}
        </span>
      </div>

      <p className="text-sm text-ink-soft">
        El pago lo coordinamos por WhatsApp cuando confirmes el pedido.
      </p>

      {blocked ? (
        <span aria-disabled="true" className={cn(cta, "cursor-not-allowed opacity-45")}>
          Continuar con el pedido
        </span>
      ) : (
        <Link href="/checkout" className={cta}>
          Continuar con el pedido
        </Link>
      )}
    </aside>
  );
}

export function CartView() {
  const { lines, ready, setQuantity, remove } = useCart();
  const [cart, setCart] = useState<ResolvedCart | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    resolveCartAction(lines)
      .then((resolved) => {
        if (cancelled) return;
        setCart(resolved);
        setFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [ready, lines]);

  if (!ready) return <CartSkeleton />;
  if (lines.length === 0) return <EmptyCart />;
  if (!cart) return failed ? <CartError /> : <CartSkeleton />;

  return (
    <div className="space-y-6">
      {failed ? <CartError /> : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-12">
        <ul className="space-y-4">
          {cart.lines.map((line) => (
            <CartLine
              key={line.variantId}
              line={line}
              onQuantity={setQuantity}
              onRemove={remove}
            />
          ))}
        </ul>

        <CartSummary cart={cart} />
      </div>
    </div>
  );
}
