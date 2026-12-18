import type { Metadata } from "next";
import { BestSellers } from "@/components/admin/BestSellers";
import { StatCards } from "@/components/admin/StatCards";
import { getDb } from "@/db";
import { createAdminStatsStore } from "@/lib/admin-stats";

export const metadata: Metadata = {
  title: "Cómo va el mes",
  robots: { index: false, follow: false },
};

/**
 * Cómo va el mes (S1, S7, T7): dos cosas y nada más — cuánto entró este mes y
 * qué se vendió más. Los pedidos pendientes y los cancelados no se cuentan.
 */
export default async function EstadisticasPage() {
  const stats = await createAdminStatsStore(getDb()).monthStats();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl">Cómo va el mes</h1>
        <p className="text-sm text-ink-soft">
          Acá ves, sin vueltas, cuánto vendiste este mes y qué productos salieron más.
        </p>
      </header>

      <StatCards month={stats.window} revenueCents={stats.revenueCents} />

      <BestSellers items={stats.bestSellers} />
    </div>
  );
}
