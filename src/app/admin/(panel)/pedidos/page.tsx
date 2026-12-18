import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/admin/OrderList";
import { Button, buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { getDb } from "@/db";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  createAdminOrderStore,
  type OrderStatus,
} from "@/lib/admin-orders";

export const metadata: Metadata = {
  title: "Pedidos",
  robots: { index: false, follow: false },
};

const SELECT_CLASS =
  "h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-base text-ink focus:border-gold focus:outline-none";

const STATUS_FILTERS = [
  { value: "", label: "Todos los estados" },
  ...ORDER_STATUSES.map((status) => ({ value: status, label: ORDER_STATUS_LABELS[status] })),
];

function isOrderStatus(value: string | undefined): value is OrderStatus {
  return value !== undefined && (ORDER_STATUSES as readonly string[]).includes(value);
}

/**
 * Bandeja de pedidos (S1, T6): los más nuevos primero, con búsqueda por código,
 * nombre o teléfono y filtro por estado. Tocar un pedido lo abre.
 */
export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const estadoRaw = typeof params.estado === "string" ? params.estado : undefined;
  const status = isOrderStatus(estadoRaw) ? estadoRaw : undefined;

  const store = createAdminOrderStore(getDb());
  const items = await store.list({ search: q, status });

  const hasFilters = q.length > 0 || status !== undefined;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <h1 className="text-3xl">Pedidos</h1>
        <p className="text-sm text-ink-soft">
          Acá ves los pedidos que entraron, del más nuevo al más viejo. Buscá por código, nombre o
          teléfono, o filtrá por estado. Tocá uno para verlo y cambiar su estado.
        </p>
      </header>

      <form method="get" className="space-y-3 rounded-3xl border border-line bg-white/70 p-4">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Buscar por código, nombre o teléfono"
          aria-label="Buscar por código, nombre o teléfono"
          className="h-14"
        />

        <select
          name="estado"
          defaultValue={status ?? ""}
          aria-label="Filtrar por estado"
          className={SELECT_CLASS}
        >
          {STATUS_FILTERS.map((filter) => (
            <option key={filter.value} value={filter.value}>
              {filter.label}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-1">
            Buscar
          </Button>
          {hasFilters ? (
            <Link href="/admin/pedidos" className={buttonClass("secondary", "lg")}>
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      {items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No encontramos pedidos" : "Todavía no entraron pedidos"}
          description={
            hasFilters
              ? "Probá con otro código, otro nombre u otro estado."
              : "Cuando una clienta confirme una compra, el pedido va a aparecer acá."
          }
        />
      ) : (
        <OrderList items={items} />
      )}
    </div>
  );
}
