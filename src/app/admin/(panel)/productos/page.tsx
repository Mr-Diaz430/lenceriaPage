import type { Metadata } from "next";
import Link from "next/link";
import {
  createAdminProductStore,
  type AdminProductStatus,
} from "@/lib/admin-products";
import { listCategories } from "@/lib/catalog";
import { getDb } from "@/db";
import { ProductList } from "@/components/admin/ProductList";
import { Button, buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";

export const metadata: Metadata = {
  title: "Productos",
  robots: { index: false, follow: false },
};

const SELECT_CLASS =
  "h-14 w-full rounded-2xl border border-line bg-white/70 px-4 text-base text-ink focus:border-gold focus:outline-none";

const STATUS_FILTERS = [
  { value: "", label: "Todos" },
  { value: "active", label: "Publicados" },
  { value: "draft", label: "Borradores" },
  { value: "archived", label: "Archivados" },
] as const;

function isStatus(value: string | undefined): value is AdminProductStatus {
  return value === "active" || value === "draft" || value === "archived";
}

/**
 * Lista de productos (S1, T4): primero los más nuevos, con buscador y filtros
 * de categoría y estado. Cada fila se toca para editarla.
 */
export default async function ProductosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const categoriaRaw = typeof params.categoria === "string" ? params.categoria : "";
  const categoryId = /^\d+$/.test(categoriaRaw) ? Number(categoriaRaw) : undefined;
  const estadoRaw = typeof params.estado === "string" ? params.estado : undefined;
  const status = isStatus(estadoRaw) ? estadoRaw : undefined;

  const store = createAdminProductStore(getDb());
  const [items, categories] = await Promise.all([
    store.list({ search: q, categoryId, status }),
    listCategories(),
  ]);

  const hasFilters = q.length > 0 || categoryId !== undefined || status !== undefined;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl">Productos</h1>
          <Link href="/admin/productos/nuevo" className={buttonClass("primary", "lg")}>
            Cargar producto
          </Link>
        </div>
        <p className="text-sm text-ink-soft">
          Buscá un producto o filtrá la lista. Tocá uno para cambiar sus datos o su stock.
        </p>
      </header>

      <form method="get" className="space-y-3 rounded-3xl border border-line bg-white/70 p-4">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre"
          aria-label="Buscar por nombre"
          className="h-14"
        />

        <div className="grid grid-cols-2 gap-3">
          <select
            name="categoria"
            defaultValue={categoriaRaw}
            aria-label="Filtrar por categoría"
            className={SELECT_CLASS}
          >
            <option value="">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            name="estado"
            defaultValue={status ?? ""}
            aria-label="Filtrar por estado"
            className={SELECT_CLASS}
          >
            {STATUS_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <Button type="submit" size="lg" className="flex-1">
            Buscar
          </Button>
          {hasFilters ? (
            <Link href="/admin/productos" className={buttonClass("secondary", "lg")}>
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      {items.length === 0 ? (
        <EmptyState
          title={hasFilters ? "No encontramos productos" : "Todavía no cargaste productos"}
          description={
            hasFilters
              ? "Probá con otro nombre o quitá los filtros."
              : "Cargá tu primer producto con su precio y sus talles."
          }
          action={
            <Link href="/admin/productos/nuevo" className={buttonClass("primary", "lg")}>
              Cargar producto
            </Link>
          }
        />
      ) : (
        <ProductList items={items} />
      )}
    </div>
  );
}
