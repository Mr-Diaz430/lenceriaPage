import { SearchIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

/** Plain GET form: search works with no JavaScript at all. */
export function SearchBar({
  className,
  defaultValue = "",
  autoFocus = false,
}: {
  className?: string;
  defaultValue?: string;
  autoFocus?: boolean;
}) {
  return (
    <form action="/buscar" method="get" role="search" className={cn("relative", className)}>
      <label htmlFor="buscar-productos" className="sr-only">
        Buscar productos
      </label>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-soft/60" />
      <input
        id="buscar-productos"
        type="search"
        name="q"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        placeholder="Buscar conjuntos, corpiños…"
        className="h-11 w-full rounded-full border border-line bg-white/70 pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft/50 focus:border-gold focus:outline-none"
      />
    </form>
  );
}
