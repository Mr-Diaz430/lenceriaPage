import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusControl } from "@/components/admin/OrderStatusControl";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { getDb } from "@/db";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  buildOrderReplyMessage,
  createAdminOrderStore,
  customerWhatsappUrl,
  formatOrderDateTime,
  lineTotalCents,
} from "@/lib/admin-orders";
import { formatArs } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pedido",
  robots: { index: false, follow: false },
};

/**
 * Detalle del pedido (S1, T6): la foto de lo que compró, sus datos y el estado,
 * con un botón para escribirle por WhatsApp y el control para cambiarlo.
 */
export default async function PedidoPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const store = createAdminOrderStore(getDb());
  const order = await store.detailByCode(code);
  if (!order) notFound();

  const message = buildOrderReplyMessage({
    code: order.code,
    customerName: order.customerName,
  });

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <Link href="/admin/pedidos" className="text-sm text-gold">
          ‹ Volver a pedidos
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl text-ink">{order.code}</h1>
          <Badge tone={ORDER_STATUS_TONES[order.status]}>
            {ORDER_STATUS_LABELS[order.status]}
          </Badge>
        </div>
        <p className="text-sm text-ink-soft">Entró el {formatOrderDateTime(order.createdAt)}</p>
      </header>

      <section className="space-y-2 rounded-3xl border border-line bg-white/70 p-4">
        <h2 className="text-lg">Datos de la clienta</h2>
        <p className="text-base text-ink">{order.customerName}</p>
        <p className="text-sm text-ink-soft">
          Teléfono: <span className="text-ink">{order.customerPhone}</span>
        </p>
        <p className="text-sm text-ink-soft">
          Comentarios:{" "}
          <span className="text-ink">{order.notes.trim() || "Sin comentarios"}</span>
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg">Lo que compró</h2>
        <ul className="divide-y divide-line/70 rounded-3xl border border-line bg-white/70 px-4">
          {order.items.map((item) => (
            <li key={item.id} className="space-y-1 py-4">
              <div className="flex items-start justify-between gap-3">
                <span className="font-display text-base text-ink">{item.productName}</span>
                <span className="shrink-0 font-medium text-ink tabular-nums">
                  {formatArs(lineTotalCents(item))}
                </span>
              </div>
              <p className="text-xs text-ink-soft">
                {["Talle " + item.size, item.color].filter(Boolean).join(" · ")} · x{item.quantity}{" "}
                · {formatArs(item.unitPriceCents)} c/u
              </p>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-line pt-4">
          <span className="text-sm text-ink-soft">Total del pedido</span>
          <span className="font-display text-2xl text-ink tabular-nums">
            {formatArs(order.totalCents)}
          </span>
        </div>
      </section>

      {/* Remounted on every status so the correction select never shows a stale value. */}
      <OrderStatusControl key={order.status} code={order.code} status={order.status} />

      <a
        href={customerWhatsappUrl(order.customerPhone, message)}
        target="_blank"
        rel="noreferrer"
        className={buttonClass("gold", "lg", "w-full")}
      >
        Escribirle por WhatsApp
      </a>
    </div>
  );
}
