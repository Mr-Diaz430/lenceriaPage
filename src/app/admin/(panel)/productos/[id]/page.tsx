import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { archiveProductAction } from "@/app/actions/admin-products";
import { ProductForm } from "@/components/admin/ProductForm";
import { ProductPhotos } from "@/components/admin/ProductPhotos";
import { VariantStockEditor } from "@/components/admin/VariantStockEditor";
import { Button } from "@/components/ui/Button";
import { getDb } from "@/db";
import { createAdminPhotoStore } from "@/lib/admin-photos";
import { createAdminProductStore } from "@/lib/admin-products";
import { listCategories } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Editar producto",
  robots: { index: false, follow: false },
};

/**
 * Edición de un producto (T4): sus datos en un formulario y, abajo, la matriz de
 * talles con cantidad, pausa y aviso de stock bajo.
 */
export default async function EditarProductoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) notFound();

  const store = createAdminProductStore(getDb());
  const [product, categories, photos] = await Promise.all([
    store.detail(productId),
    listCategories(),
    createAdminPhotoStore(getDb()).list(productId),
  ]);
  if (!product) notFound();

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <Link href="/admin/productos" className="text-sm text-gold">
          ‹ Volver a productos
        </Link>
        <h1 className="text-3xl">{product.name}</h1>
        {product.status === "archived" ? (
          <p className="rounded-2xl bg-cream px-4 py-3 text-sm text-ink-soft">
            Este producto está archivado: no se ve en la tienda. Si querés volver a mostrarlo,
            cambialo a “Sí, publicarlo”.
          </p>
        ) : null}
      </header>

      <ProductForm
        mode="edit"
        product={product}
        categories={categories.map((category) => ({ id: category.id, name: category.name }))}
      />

      <VariantStockEditor productId={product.id} variants={product.variants} />

      <ProductPhotos productId={product.id} productName={product.name} photos={photos} />

      <section className="space-y-3 rounded-3xl border border-line bg-cream/40 p-4">
        <h2 className="text-lg">Archivar producto</h2>
        <p className="text-sm text-ink-soft">
          Si lo archivás, deja de verse en la tienda pero no se borra nunca. Los pedidos que ya lo
          tienen quedan igual.
        </p>
        {product.status === "archived" ? (
          <p className="text-sm text-gold">Ya está archivado.</p>
        ) : (
          <form action={archiveProductAction}>
            <input type="hidden" name="productId" value={product.id} />
            <Button type="submit" variant="secondary" size="lg" className="w-full">
              Archivar producto
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
