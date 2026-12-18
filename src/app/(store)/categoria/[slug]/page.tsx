import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogFilters } from "@/components/store/CatalogFilters";
import { ProductGrid } from "@/components/store/ProductGrid";
import { Container } from "@/components/ui/Container";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  getCategoryBySlug,
  isProductSort,
  listAvailableSizes,
  listProducts,
  type ProductSort,
} from "@/lib/catalog";
import { readListParam } from "@/lib/query";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  return category ? { title: category.name } : {};
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const query = await searchParams;

  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const selectedSizes = readListParam(query.talles);
  const rawSort = Array.isArray(query.orden) ? query.orden[0] : query.orden;
  const sort: ProductSort = isProductSort(rawSort) ? rawSort : "novedades";

  const [products, sizes] = await Promise.all([
    listProducts({ categoryId: category.id, sizes: selectedSizes, sort }),
    listAvailableSizes(),
  ]);

  return (
    <Container className="py-10">
      <header className="space-y-2">
        <p className="eyebrow">Categoría</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">{category.name}</h1>
        <p className="text-sm text-ink-soft/80">
          {products.length === 1 ? "1 producto" : `${products.length} productos`}
        </p>
      </header>

      <div className="mt-6">
        <CatalogFilters
          basePath={`/categoria/${category.slug}`}
          sizes={sizes}
          selectedSizes={selectedSizes}
          sort={sort}
        />
      </div>

      <div className="mt-8">
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <EmptyState
            title="No hay productos con ese filtro"
            description="Probá con otro talle o mirá todas las categorías."
          />
        )}
      </div>
    </Container>
  );
}
