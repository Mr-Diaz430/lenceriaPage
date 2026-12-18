/**
 * The owner panel navigation, as plain data (S1, T3).
 *
 * Every section of the panel is declared here once, so a later task adds a
 * section in this file and both the guided home and the phone bottom navigation
 * pick it up without touching layout code.
 *
 * Wording rules for the strings below: Argentine Spanish, everyday words, no
 * jargon and no English. The owner reads these, not a developer.
 */

/** The line icons the panel ships; `AdminNavIcon` maps each one to a drawing. */
export const ADMIN_NAV_ICONS = ["productos", "categorias", "pedidos", "mes"] as const;

export type AdminNavIconName = (typeof ADMIN_NAV_ICONS)[number];

export type AdminNavItem = {
  /** Stable route for the section; the target page arrives in a later task. */
  href: string;
  /** Big, plain label the owner reads and taps. */
  label: string;
  /** One short sentence explaining what she can do there. */
  description: string;
  /** Which line icon stands for the section. */
  icon: AdminNavIconName;
};

/** The five things the owner can do, in the order she meets them (T3, T4, T7). */
export const ADMIN_NAV: readonly AdminNavItem[] = [
  {
    href: "/admin/productos",
    label: "Productos y stock",
    description: "Cargá o editá tus productos, sus fotos, precios y talles.",
    icon: "productos",
  },
  {
    href: "/admin/categorias",
    label: "Categorías",
    description: "Creá y ordená las categorías de tu tienda. Para sacar una, se archiva.",
    icon: "categorias",
  },
  {
    href: "/admin/pedidos",
    label: "Pedidos",
    description: "Mirá los pedidos que entraron y marcalos como pagados o entregados.",
    icon: "pedidos",
  },
  {
    href: "/admin/ajustes",
    label: "Datos de la tienda",
    description: "Cambiá el nombre de la tienda, el WhatsApp y los textos que ven tus clientas.",
    // No hay un ícono propio para los datos todavía, así que reusa el de productos.
    icon: "productos",
  },
  {
    href: "/admin/estadisticas",
    label: "Cómo va el mes",
    description: "Mirá cuánto vendiste este mes y qué productos se vendieron más.",
    icon: "mes",
  },
];
