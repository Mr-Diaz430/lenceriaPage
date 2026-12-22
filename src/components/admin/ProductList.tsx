import Link from "next/link";
import type {
  AdminProductListItem,
  AdminProductPhoto,
  AdminProductStatus,
} from "@/lib/admin-products";
import { formatArs } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { BagIcon } from "@/components/ui/icons";
import { ProductImage } from "@/components/store/ProductImage";

const STATUS_LABELS: Record<AdminProductStatus, { label: string; tone: BadgeTone }> = {
  active: { label: "Publicado", tone: "gold" },
  draft: { label: "Borrador", tone: "muted" },
  archived: { label: "Archivado", tone: "rose" },
};

/**
 * The product list (S3, T1): a compact, scannable table instead of the old
 * stacked cards. From `sm` up the row is a real table row; on phones each
 * product collapses into a stacked, full-width target so the list stays
 * readable without horizontal scrolling (S7). Each row's thumbnail shows the
 * product's first photo (S14), and keeps the neutral placeholder when the
 * product has none.
 *
 * S8: from `lg` up the desktop shell breaks out of the panel's narrow column
 * and centers itself, so the five columns get room to breathe. S9: the stock
 * cell shows the bare count of active units, or "Sin stock" at zero.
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
                <ProductThumb photo={item.photo} name={item.name} />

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
                      <StockValue units={item.stockUnits} className="truncate" />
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
      <div className="hidden overflow-hidden rounded-3xl border border-line bg-white/80 shadow-soft sm:block lg:relative lg:left-1/2 lg:-translate-x-1/2 lg:w-[min(calc(100vw-4rem),64rem)]">
        <table className="w-full border-collapse text-left text-sm lg:table-fixed">
          <thead>
            <tr className="border-b border-line text-[0.65rem] tracking-[0.16em] text-ink-soft uppercase">
              <th scope="col" className="px-4 py-3 font-medium lg:w-[34%] lg:px-6">
                Producto
              </th>
              <th scope="col" className="px-4 py-3 font-medium lg:px-6">
                Precio
              </th>
              <th scope="col" className="px-4 py-3 font-medium lg:px-6">
                Stock
              </th>
              <th scope="col" className="px-4 py-3 font-medium lg:px-6">
                Estado
              </th>
              <th scope="col" className="px-4 py-3 text-right font-medium lg:px-6">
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
                  <td className="px-4 py-3 lg:px-6">
                    <Link href={`/admin/productos/${item.id}`} className="flex items-center gap-3">
                      <ProductThumb photo={item.photo} name={item.name} />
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
                  <td className="px-4 py-3 font-medium text-ink tabular-nums lg:px-6 lg:whitespace-nowrap">
                    {formatArs(item.priceCents)}
                  </td>
                  <td className="px-4 py-3 lg:px-6 lg:whitespace-nowrap">
                    <StockValue units={item.stockUnits} />
                  </td>
                  <td className="px-4 py-3 lg:px-6 lg:whitespace-nowrap">
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right lg:px-6 lg:whitespace-nowrap">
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

/**
 * The Stock value (S9): the bare count of units a shopper can buy, or
 * "Sin stock" at zero. The old "N de M talles con stock" line is gone.
 */
function StockValue({ units, className }: { units: number; className?: string }) {
  if (units <= 0) {
    return <span className={cn("text-rose-deep", className)}>Sin stock</span>;
  }
  return <span className={cn("text-ink-soft tabular-nums", className)}>{units}</span>;
}

/**
 * The row thumbnail (S14): the product's first photo fills the same 48px slot,
 * with the alt from the stored photo (or the product name when it is blank).
 * Without a photo the slot keeps its BagIcon-on-cream placeholder, so a missing
 * image never renders as an empty or broken box.
 */
function ProductThumb({ photo, name }: { photo: AdminProductPhoto | null; name: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line",
        // A real photo gets a solid frame (dashed would read as "missing"); the
        // placeholder keeps its dashed border and cream fill.
        photo ? "border-solid" : "border-dashed bg-cream text-ink-soft/50",
      )}
    >
      {photo ? (
        <ProductImage src={photo.url} alt={photo.alt || name} sizes="48px" />
      ) : (
        <BagIcon className="size-6" />
      )}
    </span>
  );
}
