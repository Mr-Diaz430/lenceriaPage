import Link from "next/link";
import type { AdminProductListItem, AdminProductStatus } from "@/lib/admin-products";
import { formatArs } from "@/lib/money";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { BagIcon } from "@/components/ui/icons";

const STATUS_LABELS: Record<AdminProductStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Publicado", tone: "gold" },
  draft: { label: "Borrador", tone: "muted" },
  archived: { label: "Archivado", tone: "rose" },
};

/**
 * The product list (S1): every row is one big, tappable card with the few
 * numbers the owner needs. Photos belong to T5, so a neutral placeholder stands
 * where a thumbnail will go.
 */
export function ProductList({ items }: { items: AdminProductListItem[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const status = STATUS_LABELS[item.status];
        return (
          <li key={item.id}>
            <Link
              href={`/admin/productos/${item.id}`}
              className="flex items-center gap-4 rounded-3xl border border-line bg-white/80 p-4 shadow-soft transition-colors hover:border-gold/60 active:bg-blush/40"
            >
              <span
                aria-hidden
                className="flex size-16 shrink-0 items-center justify-center rounded-2xl border border-dashed border-line bg-cream text-ink-soft/50"
              >
                <BagIcon className="size-7" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="truncate font-display text-lg text-ink">{item.name}</span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </span>
                <span className="mt-1 block text-sm text-ink-soft">{item.categoryName}</span>
                <span className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium text-ink">{formatArs(item.priceCents)}</span>
                  <span className="text-ink-soft">{item.stockSummary}</span>
                </span>
              </span>

              <span aria-hidden className="text-2xl text-gold">
                ›
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
