import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/store/ProductGallery";
import { ProductPurchase } from "@/components/store/ProductPurchase";
import { Container } from "@/components/ui/Container";
import { getProductBySlug } from "@/lib/catalog";
import { formatArs } from "@/lib/money";

type ProductPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  return product ? { title: product.name } : {};
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  return (
    <Container className="py-8 sm:py-12">
      <Link
        href={`/categoria/${product.categorySlug}`}
        className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink"
      >
        ← {product.categoryName}
      </Link>

      <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
        <ProductGallery images={product.images} productName={product.name} />

        <div className="space-y-5">
          <div className="space-y-2">
            <p className="eyebrow">{product.categoryName}</p>
            <h1 className="font-display text-3xl text-ink sm:text-4xl">{product.name}</h1>
            <p className="text-xl text-ink tabular-nums">{formatArs(product.priceCents)}</p>
          </div>

          <p className="text-ink-soft">{product.description}</p>

          <ProductPurchase product={product} />
        </div>
      </div>
    </Container>
  );
}
