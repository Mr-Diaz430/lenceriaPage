import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CatalogFilters } from "@/components/store/CatalogFilters";
import { ProductGrid } from "@/components/store/ProductGrid";
import { Container } from "@/components/ui/Container";
import { EmptyState } from "@/components/ui/EmptyState";
import { getDb } from "@/db";
import {
  isProductSort,
  listAvailableSizes,
  listProducts,
  type ProductSort,
} from "@/lib/catalog";
import { createCategoryStore } from "@/lib/categories";
import { readListParam } from "@/lib/query";

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const resolution = await createCategoryStore(getDb()).resolve(slug);
  if (resolution.kind !== "current") return {};
  const metadata: Metadata = { title: resolution.category.name };
  // An archived category page keeps serving (L5/S1), so it must not be indexed.
  if (resolution.category.archivedAt) {
    metadata.robots = { index: false, follow: false };
  }
  return metadata;
}

/**
 * `/categoria/<slug>` (T5, S1, S2). A slug the category no longer uses answers a
 * permanent redirect to its current one, so a shared link never breaks; a slug
 * nobody ever owned answers not-found. An archived category keeps serving: it
 * leaves the listings (nav, footer, home) but its page and its products stay
 * public, so internal links keep working.
 */
export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const { slug } = await params;
  const query = await searchParams;

  const resolution = await createCategoryStore(getDb()).resolve(slug);
  if (resolution.kind === "missing") notFound();
  // A Server Component's `permanentRedirect` answers 308 by design, so S2's
  // literal 301 is a recorded deviation; 308 is chosen because it preserves the
  // request method.
  if (resolution.kind === "redirect") permanentRedirect(`/categoria/${resolution.toSlug}`);
  const category = resolution.category;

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
