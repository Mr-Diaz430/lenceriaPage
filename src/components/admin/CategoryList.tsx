import type { AdminCategoryListItem } from "@/lib/admin-categories";
import { CategoryRow } from "@/components/admin/CategoryRow";

/**
 * La lista de categorías (T4): en el orden en que se ven en la tienda, con las
 * archivadas incluidas para que la dueña nunca pierda el acceso a una categoría
 * que archivó. Cada fila se maneja sola.
 */
export function CategoryList({ items }: { items: AdminCategoryListItem[] }) {
  return (
    <ul className="space-y-4">
      {items.map((item, index) => (
        <li key={item.id}>
          <CategoryRow
            item={item}
            isFirst={index === 0}
            isLast={index === items.length - 1}
          />
        </li>
      ))}
    </ul>
  );
}
