import Link from "next/link";
import { PRODUCT_SORTS, type ProductSort } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { buildHref, toggleInList } from "@/lib/query";

const CHIP =
  "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-xs tracking-wide transition-colors";
const CHIP_IDLE = "border-line bg-white/60 text-ink-soft hover:border-ink/35 hover:text-ink";
const CHIP_ACTIVE = "border-ink bg-ink text-bone";

export function CatalogFilters({
  basePath,
  sizes,
  selectedSizes,
  sort,
}: {
  basePath: string;
  sizes: string[];
  selectedSizes: string[];
  sort: ProductSort;
}) {
  return (
    <div className="space-y-3 border-y border-line/70 py-4">
      <div className="flex items-center gap-2 overflow-x-auto">
        <span className="eyebrow shrink-0 pr-1">Talles</span>
        {sizes.map((size) => {
          const active = selectedSizes.includes(size);
          const nextSizes = toggleInList(selectedSizes, size).join(",");
          return (
            <Link
              key={size}
              href={buildHref(basePath, { talles: nextSizes || undefined, orden: sort })}
              aria-current={active ? "true" : undefined}
              className={cn(CHIP, active ? CHIP_ACTIVE : CHIP_IDLE)}
            >
              {size}
            </Link>
          );
        })}
        {selectedSizes.length > 0 ? (
          <Link
            href={buildHref(basePath, { orden: sort })}
            className="shrink-0 px-2 text-xs text-rose-deep underline underline-offset-4"
          >
            Limpiar
          </Link>
        ) : null}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto">
        <span className="eyebrow shrink-0 pr-1">Orden</span>
        {PRODUCT_SORTS.map((option) => (
          <Link
            key={option.value}
            href={buildHref(basePath, {
              talles: selectedSizes.join(",") || undefined,
              orden: option.value,
            })}
            aria-current={option.value === sort ? "true" : undefined}
            className={cn(CHIP, option.value === sort ? CHIP_ACTIVE : CHIP_IDLE)}
          >
            {option.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
