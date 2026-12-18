"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminNavIcon } from "@/components/admin/AdminNavIcon";
import { ADMIN_NAV } from "@/lib/admin-nav";
import { cn } from "@/lib/cn";

/** True while the current URL belongs to the navigation entry's section. */
function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Phone-first bottom navigation (S1, T3): one large tap target per section with
 * its icon and plain label. It is a Client Component only because it needs the
 * current path to mark which section is open.
 */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Secciones del panel"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur"
    >
      <ul className="mx-auto flex w-full max-w-2xl">
        {ADMIN_NAV.map((item) => {
          const active = isActive(pathname, item.href);

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-20 flex-col items-center justify-center gap-1.5 px-1 text-center text-xs font-medium tracking-wide transition-colors",
                  active ? "text-ink" : "text-ink-soft hover:text-ink",
                )}
              >
                <AdminNavIcon
                  name={item.icon}
                  className={cn("size-6", active ? "text-gold" : undefined)}
                />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
