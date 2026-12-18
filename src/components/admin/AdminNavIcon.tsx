import type { ComponentType } from "react";
import { BagIcon } from "@/components/ui/icons";
import type { AdminNavIconName } from "@/lib/admin-nav";

type IconProps = { className?: string };

const SVG = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** A lidded box: the products she keeps on the shelf. */
function BoxIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...SVG} className={className}>
      <path d="M4 8.2 12 4l8 4.2v7.6L12 20l-8-4.2Z" />
      <path d="m4 8.2 8 4.3 8-4.3M12 12.5V20" />
    </svg>
  );
}

/** A price tag: how the products are grouped into categories. */
function TagIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...SVG} className={className}>
      <path d="M11.6 4H20v8.4l-7.5 7.5a1.4 1.4 0 0 1-2 0l-6.4-6.4a1.4 1.4 0 0 1 0-2Z" />
      <circle cx="15.8" cy="8.2" r="1.2" />
    </svg>
  );
}

/** Rising bars: how the month is going. */
function ChartIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" {...SVG} className={className}>
      <path d="M4 20V4M4 20h16" />
      <path d="M8 20v-5M12.5 20v-9M17 20v-13" />
    </svg>
  );
}

/** Each navigation icon name resolves to one drawing; the map keeps it exhaustive. */
const ICONS: Record<AdminNavIconName, ComponentType<IconProps>> = {
  productos: BoxIcon,
  categorias: TagIcon,
  pedidos: BagIcon,
  mes: ChartIcon,
};

/** Renders the icon named by the navigation model, reusing the boutique line style. */
export function AdminNavIcon({ name, className }: { name: AdminNavIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} />;
}
