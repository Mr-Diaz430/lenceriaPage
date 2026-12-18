import type { Metadata } from "next";
import Link from "next/link";
import { AdminNavIcon } from "@/components/admin/AdminNavIcon";
import { ADMIN_NAV } from "@/lib/admin-nav";

export const metadata: Metadata = {
  title: "Panel",
  robots: { index: false, follow: false },
};

/**
 * Guided home (S1, T3): the things the owner can do, each as one big card that
 * explains itself in everyday words. Every card comes from `ADMIN_NAV`, so a new
 * section shows up here without touching this file.
 */
export default function AdminHomePage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-3xl">¿Qué querés hacer hoy?</h1>
        <p className="text-sm text-ink-soft">
          Tocá la opción que necesites. Te vamos guiando paso a paso, no hace falta saber nada de
          computación.
        </p>
      </header>

      <ul className="space-y-4">
        {ADMIN_NAV.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className="flex items-center gap-4 rounded-3xl border border-line bg-white/80 p-5 shadow-soft transition-colors hover:border-gold/60 active:bg-blush/40"
            >
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-blush text-ink">
                <AdminNavIcon name={item.icon} className="size-7" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-xl text-ink">{item.label}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">{item.description}</span>
              </span>
              <span aria-hidden className="ml-auto text-2xl text-gold">
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="rounded-3xl border border-line bg-cream/60 p-5">
        <h2 className="text-xs tracking-[0.22em] text-gold uppercase">Primeros pasos</h2>
        <ol className="mt-3 space-y-2 text-sm text-ink-soft">
          <li>1. Empezá cargando tus productos con sus fotos, precios y talles.</li>
          <li>2. Agrupá tus productos en categorías y ordenalas desde “Categorías”.</li>
          <li>3. Cuando entre un pedido, abrilo y marcalo como pagado o entregado.</li>
          <li>4. Cuando quieras, entrá a “Cómo va el mes” para ver cuánto vendiste.</li>
          <li>5. Si necesitás cambiar el nombre de la tienda o el WhatsApp, entrá a “Datos de la tienda”.</li>
        </ol>
      </section>
    </div>
  );
}
