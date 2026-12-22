import type { AdminCategoryListItem } from "@/lib/admin-categories";
import { CategoryRow } from "@/components/admin/CategoryRow";

/**
 * La tabla "Orden de la tienda" (T2, S5, S7): una fila por categoría, en el
 * orden en que se ven en la tienda, con las archivadas incluidas para que la
 * dueña nunca pierda el acceso a una categoría que archivó.
 *
 * En teléfonos la tabla se apila en tarjetas (thead oculto, filas en grilla)
 * para no necesitar desplazamiento horizontal; desde `sm` es una tabla común.
 */
export function CategoryList({ items }: { items: AdminCategoryListItem[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white/80 shadow-soft">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-line text-[0.65rem] tracking-[0.16em] text-ink-soft uppercase">
            <th scope="col" className="px-4 py-3 font-medium">
              Orden
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Categoría
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Productos
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              Estado
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody className="block sm:table-row-group">
          {items.map((item, index) => (
            <CategoryRow
              key={item.id}
              item={item}
              isFirst={index === 0}
              isLast={index === items.length - 1}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
