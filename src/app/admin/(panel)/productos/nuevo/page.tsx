import type { Metadata } from "next";
import Link from "next/link";
import { listCategories } from "@/lib/catalog";
import { ProductForm } from "@/components/admin/ProductForm";

export const metadata: Metadata = {
  title: "Cargar producto",
  robots: { index: false, follow: false },
};

/** Paso 1 de la carga (T4): los datos del producto; los talles van después. */
export default async function NuevoProductoPage() {
  const categories = await listCategories();

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link href="/admin/productos" className="text-sm text-gold">
          ‹ Volver a productos
        </Link>
        <h1 className="text-3xl">Cargar producto</h1>
        <p className="text-sm text-ink-soft">
          Completá los datos y guardá. Después vas a poder agregar los talles y el stock de cada uno.
        </p>
      </header>

      <ProductForm
        mode="create"
        categories={categories.map((category) => ({ id: category.id, name: category.name }))}
      />
    </div>
  );
}
