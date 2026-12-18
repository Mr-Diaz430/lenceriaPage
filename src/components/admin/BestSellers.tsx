import { EmptyState } from "@/components/ui/EmptyState";
import type { BestSeller } from "@/lib/admin-stats";
import { formatArs } from "@/lib/money";

/** `1 unidad` / `3 unidades`: the owner reads units, not a bare number. */
function unitsLabel(units: number): string {
  return units === 1 ? "1 unidad" : `${units} unidades`;
}

/**
 * Los más vendidos (S7, T7): el puesto, el producto, cuántas unidades salieron y
 * cuánto dejó cada uno. Sin ventas, una frase corta en lugar de una lista vacía.
 */
export function BestSellers({ items }: { items: BestSeller[] }) {
  return (
    <section className="space-y-3">
      <h2 className="text-2xl">Más vendidos</h2>
      <p className="text-sm text-ink-soft">Los productos que más unidades vendieron este mes.</p>

      {items.length === 0 ? (
        <EmptyState title="Todavía no vendiste nada este mes" />
      ) : (
        <ol className="space-y-3">
          {items.map((item) => (
            <li
              key={item.productSlug}
              className="flex items-center gap-4 rounded-3xl border border-line bg-white/80 p-4"
            >
              <span
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blush font-display text-2xl text-ink"
              >
                {item.position}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl text-ink">{item.productName}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">
                  {unitsLabel(item.units)} · {formatArs(item.revenueCents)}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
