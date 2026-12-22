import type { AdminCategoryListItem } from "@/lib/admin-categories";
import { CategoryRow } from "@/components/admin/CategoryRow";

/**
 * La tabla "Orden de la tienda" (T2, S5, S7): una fila por categoría, en el
 * orden en que se ven en la tienda, con las archivadas incluidas para que la
 * dueña nunca pierda el acceso a una categoría que archivó.
 *
 * En teléfonos la tabla se apila en tarjetas (thead oculto, filas en grilla)
 * para no necesitar desplazamiento horizontal; desde `sm` es una tabla común.
 *
 * S8: desde `lg` la tabla se sale de la columna angosta del panel y se centra,
 * para que las cinco columnas respiren sin cambiar el resto del panel.
 */
export function CategoryList({ items }: { items: AdminCategoryListItem[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-white/80 shadow-soft lg:relative lg:left-1/2 lg:-translate-x-1/2 lg:w-[min(calc(100vw-4rem),64rem)]">
      <table className="w-full border-collapse text-left text-sm lg:table-fixed">
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-line text-[0.65rem] tracking-[0.16em] text-ink-soft uppercase">
            <th scope="col" className="px-4 py-3 font-medium lg:px-6">
              Orden
            </th>
            <th scope="col" className="px-4 py-3 font-medium lg:px-6">
              Categoría
            </th>
            <th scope="col" className="px-4 py-3 font-medium lg:px-6">
              Productos
            </th>
            <th scope="col" className="px-4 py-3 font-medium lg:px-6">
              Estado
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium lg:w-[26%] lg:px-6">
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
