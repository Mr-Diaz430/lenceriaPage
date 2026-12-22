import Link from "next/link";
import type { AdminProductListItem, AdminProductStatus } from "@/lib/admin-products";
import { formatArs } from "@/lib/money";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { BagIcon } from "@/components/ui/icons";

const STATUS_LABELS: Record<AdminProductStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Publicado", tone: "gold" },
  draft: { label: "Borrador", tone: "muted" },
  archived: { label: "Archivado", tone: "rose" },
};

/**
 * The product list (S3, T1): a compact, scannable table instead of the old
 * stacked cards. From `sm` up the row is a real table row; on phones each
 * product collapses into a stacked, full-width target so the list stays
 * readable without horizontal scrolling (S7). Photos belong to a later task, so
 * a neutral placeholder stands where a thumbnail will go.
 */
export function ProductList({ items }: { items: AdminProductListItem[] }) {
  return (
    <>
      {/* Phone (S7): one compact shell whose borderless rows still read as a table. */}
      <ul className="divide-y divide-line/70 overflow-hidden rounded-3xl border border-line bg-white/80 shadow-soft sm:hidden">
        {items.map((item) => {
          const status = STATUS_LABELS[item.status];
          return (
            <li key={item.id}>
              <Link
                href={`/admin/productos/${item.id}`}
                className="flex items-start gap-3 px-3 py-3 transition-colors active:bg-blush/40"
              >
                <ProductThumb />

                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="truncate font-display text-base text-ink">{item.name}</span>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-ink-soft">
                    {item.categoryName}
                  </span>
                  <span className="mt-1 flex items-center justify-between gap-3">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs">
                      <span className="font-medium text-ink tabular-nums">
                        {formatArs(item.priceCents)}
                      </span>
                      <span className="truncate text-ink-soft">{item.stockSummary}</span>
                    </span>
                    <span className="shrink-0 text-xs font-medium text-gold">
                      Editar <span aria-hidden>›</span>
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Tablet and up (S3): a table with one row per product. */}
      <div className="hidden overflow-hidden rounded-3xl border border-line bg-white/80 shadow-soft sm:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[0.65rem] tracking-[0.16em] text-ink-soft uppercase">
              <th scope="col" className="px-4 py-3 font-medium">
                Producto
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Precio
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Stock
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                Estado
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium">
                Acción
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const status = STATUS_LABELS[item.status];
              return (
                <tr
                  key={item.id}
                  className="border-b border-line/70 transition-colors last:border-0 hover:bg-blush/30"
                >
                  <td className="px-4 py-3">
                    <Link href={`/admin/productos/${item.id}`} className="flex items-center gap-3">
                      <ProductThumb />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-base text-ink">
                          {item.name}
                        </span>
                        <span className="block truncate text-xs text-ink-soft">
                          {item.categoryName}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink tabular-nums">
                    {formatArs(item.priceCents)}
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{item.stockSummary}</td>
                  <td className="px-4 py-3">
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/admin/productos/${item.id}`}
                      aria-label={`Editar ${item.name}`}
                      className={buttonClass("secondary", "sm")}
                    >
                      Editar
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The neutral thumbnail stand-in: BagIcon on cream, as before (S3). */
function ProductThumb() {
  return (
    <span
      aria-hidden
      className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-line bg-cream text-ink-soft/50"
    >
      <BagIcon className="size-6" />
    </span>
  );
}
