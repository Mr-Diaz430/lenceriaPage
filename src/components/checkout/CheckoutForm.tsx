"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createOrderAction } from "@/app/actions/checkout";
import { resolveCartAction } from "@/app/actions/cart";
import { useCart } from "@/components/cart/CartProvider";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import type { ResolvedCart } from "@/lib/cart-pricing";
import { formatArs } from "@/lib/money";

export function CheckoutForm() {
  const { lines, ready, clear } = useCart();
  const router = useRouter();
  const [cart, setCart] = useState<ResolvedCart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;

    resolveCartAction(lines)
      .then((result) => {
        if (!cancelled) setCart(result);
      })
      .catch(() => {
        if (!cancelled) setError("No pudimos revisar tu carrito. Recargá la página.");
      });

    return () => {
      cancelled = true;
    };
  }, [ready, lines]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setError(null);

    startTransition(async () => {
      const result = await createOrderAction({
        customerName: String(formData.get("customerName") ?? ""),
        customerPhone: String(formData.get("customerPhone") ?? ""),
        notes: String(formData.get("notes") ?? ""),
        lines,
      });

      if (!result.ok) {
        setError(result.message);
        return;
      }

      clear();
      router.push(`/pedido/${result.code}`);
    });
  }

  if (ready && lines.length === 0) {
    return (
      <EmptyState
        title="Tu carrito está vacío"
        description="Elegí algo lindo y volvé para terminar el pedido."
        action={
          <Link href="/" className="text-sm text-ink underline underline-offset-4">
            Ver la tienda
          </Link>
        }
      />
    );
  }

  const blocked = !cart || cart.hasUnavailable || cart.totalCents === 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="space-y-3 rounded-2xl border border-line bg-white/60 p-4">
        <h2 className="font-display text-xl text-ink">Tu pedido</h2>
        <ul className="space-y-3">
          {(cart?.lines ?? []).map((line) => (
            <li key={line.variantId} className="flex justify-between gap-3 text-sm">
              <span className="text-ink-soft">
                {line.productName} · {["Talle " + line.size, line.color].filter(Boolean).join(" · ")} · x
                {line.quantity}
              </span>
              <span className="shrink-0 text-ink tabular-nums">
                {formatArs(line.unitPriceCents * Math.min(line.quantity, line.maxQuantity))}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between border-t border-line pt-3">
          <span className="text-sm text-ink-soft">Total</span>
          <span className="font-display text-xl text-ink tabular-nums">
            {formatArs(cart?.totalCents ?? 0)}
          </span>
        </div>
        {cart?.hasUnavailable ? (
          <p className="text-sm text-rose-deep">
            Algunos productos ya no están disponibles.{" "}
            <Link href="/carrito" className="underline underline-offset-4">
              Revisá el carrito
            </Link>
            .
          </p>
        ) : null}
      </section>

      <section className="space-y-4">
        <Field id="customerName" label="Nombre y apellido">
          <Input
            id="customerName"
            name="customerName"
            autoComplete="name"
            required
            minLength={2}
            placeholder="Ana Gómez"
          />
        </Field>

        <Field id="customerPhone" label="Teléfono" hint="Con este número te escribimos por WhatsApp.">
          <Input
            id="customerPhone"
            name="customerPhone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            placeholder="381 472 8682"
          />
        </Field>

        <Field id="notes" label="Comentario (opcional)" hint="Talle alternativo, horario de entrega, lo que necesites.">
          <Textarea id="notes" name="notes" maxLength={500} placeholder="Ej.: si no hay talle M, prefiero L." />
        </Field>
      </section>

      {error ? (
        <p role="alert" className="rounded-2xl bg-blush px-4 py-3 text-sm text-rose-deep">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <Button type="submit" size="lg" className="w-full" disabled={pending || blocked}>
          {pending ? "Guardando…" : "Confirmar pedido"}
        </Button>
        <p className="text-center text-xs text-ink-soft/70">
          El pago lo coordinamos por WhatsApp cuando confirmes el pedido.
        </p>
      </div>
    </form>
  );
}
