import type { MonthWindow } from "@/lib/admin-stats";
import { formatArs } from "@/lib/money";

/**
 * El total del mes (S7, T7): un solo número grande, imposible de pasar por alto,
 * con el mes bien claro y una explicación corta de qué pedidos cuenta.
 */
export function StatCards({ month, revenueCents }: { month: MonthWindow; revenueCents: number }) {
  return (
    <section className="rounded-3xl border border-line bg-white/80 p-6 shadow-soft">
      <p className="eyebrow">Total del mes</p>
      <p className="mt-4 font-display text-5xl leading-none text-ink">{formatArs(revenueCents)}</p>
      <p className="mt-2 text-base text-ink-soft">{month.label}</p>
      <p className="mt-4 text-sm text-ink-soft">
        Cuenta solo los pedidos que marcaste como{" "}
        <strong className="font-medium text-ink">Pagado</strong> o{" "}
        <strong className="font-medium text-ink">Entregado</strong>. Los pendientes y los cancelados
        no suman.
      </p>
    </section>
  );
}
