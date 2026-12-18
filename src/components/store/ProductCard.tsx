import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { ProductImage } from "@/components/store/ProductImage";
import type { ProductSummary } from "@/lib/catalog";
import { formatArs } from "@/lib/money";

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <Link href={`/producto/${product.slug}`} className="group block">
      <div className="relative aspect-3/4 overflow-hidden rounded-2xl bg-cream">
        {product.image ? (
          <ProductImage
            src={product.image.url}
            alt={product.image.alt}
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="transition-transform duration-700 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs tracking-[0.2em] text-ink-soft/50 uppercase">
            Sin foto
          </div>
        )}
        {product.soldOut ? (
          <span className="absolute top-3 left-3">
            <Badge tone="ink">Agotado</Badge>
          </span>
        ) : null}
      </div>

      <div className="mt-3 space-y-1">
        <p className="text-[0.625rem] tracking-[0.18em] text-ink-soft/60 uppercase">
          {product.categoryName}
        </p>
        <h3 className="font-display text-lg leading-tight text-ink">{product.name}</h3>
        <p className="text-sm text-ink tabular-nums">{formatArs(product.priceCents)}</p>
        {!product.soldOut && product.sizes.length > 0 ? (
          <p className="text-xs text-ink-soft/70">Talles {product.sizes.join(" · ")}</p>
        ) : null}
      </div>
    </Link>
  );
}
