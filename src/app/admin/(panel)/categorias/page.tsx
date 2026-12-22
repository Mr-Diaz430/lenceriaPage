import type { Metadata } from "next";
import { getDb } from "@/db";
import { createAdminCategoryStore } from "@/lib/admin-categories";
import { CategoryCreateForm } from "@/components/admin/CategoryCreateForm";
import { CategoryList } from "@/components/admin/CategoryList";
import { EmptyState } from "@/components/ui/EmptyState";

export const metadata: Metadata = {
  title: "Categorías",
  robots: { index: false, follow: false },
};

/**
 * Las categorías de la tienda (T4, S1, S2): se listan en su orden público, con
 * cuántos productos tiene cada una y cuáles están archivadas. Se crean, se
 * renombran, se mueven y se archivan; nunca se borran (S1), así que una categoría
 * archivada sigue acá, a un toque de volver a mostrarse.
 *
 * T2 (S4, S5): el alta vive en un modal que abre el botón del encabezado, y el
 * orden se maneja en la tabla "Orden de la tienda".
 */
export default async function CategoriasPage() {
  const categories = await createAdminCategoryStore(getDb()).list();

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl">Tus categorías</h1>
          <CategoryCreateForm />
        </div>
        <p className="text-sm text-ink-soft">
          Acá agrupás tus productos y elegís el orden en que aparecen en la tienda. Si querés sacar
          una categoría, se archiva: se esconde de la tienda pero no se borra nada, y siempre la
          podés volver a mostrar.
        </p>
      </header>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl text-ink">Orden de la tienda</h2>
          <p className="text-sm text-ink-soft">
            Usá “Subir” y “Bajar” para cambiar el orden. Las categorías archivadas quedan acá con su
            etiqueta, listas para mostrarlas de nuevo.
          </p>
        </div>

        {categories.length === 0 ? (
          <EmptyState
            title="Todavía no cargaste categorías"
            description="Creá la primera con el botón «Agregar categoría», por ejemplo “Conjuntos”."
          />
        ) : (
          <CategoryList items={categories} />
        )}
      </section>
    </div>
  );
}
