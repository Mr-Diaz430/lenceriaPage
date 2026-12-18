import { ProductGrid } from "@/components/store/ProductGrid";
import { SearchBar } from "@/components/store/SearchBar";
import { Container } from "@/components/ui/Container";
import { EmptyState } from "@/components/ui/EmptyState";
import { searchProducts } from "@/lib/catalog";

type SearchPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata = { title: "Buscar" };

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const query = await searchParams;
  const raw = Array.isArray(query.q) ? query.q[0] : query.q;
  const term = raw?.trim() ?? "";
  const products = term ? await searchProducts(term) : [];

  return (
    <Container className="py-10">
      <header className="space-y-2">
        <p className="eyebrow">Buscar</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">¿Qué estás buscando?</h1>
      </header>

      <div className="mt-5 max-w-md">
        <SearchBar defaultValue={term} autoFocus={!term} />
      </div>

      <div className="mt-8">
        {!term ? (
          <p className="text-sm text-ink-soft">
            Escribí un nombre, un color o un tipo de prenda. Por ejemplo: conjunto, encaje, pijama.
          </p>
        ) : products.length > 0 ? (
          <>
            <p className="mb-6 text-sm text-ink-soft/80">
              {products.length === 1 ? "1 resultado" : `${products.length} resultados`} para “{term}”
            </p>
            <ProductGrid products={products} />
          </>
        ) : (
          <EmptyState
            title="No encontramos nada con eso"
            description="Probá con otra palabra: “conjunto”, “encaje”, “algodón”."
          />
        )}
      </div>
    </Container>
  );
}
