import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  formatOrderDateTime,
  type AdminOrderListItem,
} from "@/lib/admin-orders";
import { formatArs } from "@/lib/money";

/**
 * The order inbox (S1, T6): one big tappable card per order with the code, the
 * Argentina date and time, the customer name, the total and a readable status
 * chip. The whole card is the "Ver pedido" target, so the touch area is large.
 */
export function OrderList({ items }: { items: AdminOrderListItem[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            href={`/admin/pedidos/${item.code}`}
            aria-label={`Ver pedido ${item.code} de ${item.customerName}`}
            className="block rounded-3xl border border-line bg-white/80 p-4 shadow-soft transition-colors hover:border-gold/60 active:bg-blush/40"
          >
            <span className="flex items-start justify-between gap-3">
              <span className="font-display text-lg text-ink">{item.code}</span>
              <Badge tone={ORDER_STATUS_TONES[item.status]}>
                {ORDER_STATUS_LABELS[item.status]}
              </Badge>
            </span>

            <span className="mt-2 block truncate text-sm text-ink">{item.customerName}</span>
            <span className="mt-1 block text-sm text-ink-soft">
              {formatOrderDateTime(item.createdAt)}
            </span>

            <span className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
              <span className="font-medium text-ink tabular-nums">{formatArs(item.totalCents)}</span>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-gold">
                Ver pedido <span aria-hidden>›</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
