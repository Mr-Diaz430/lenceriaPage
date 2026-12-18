import Link from "next/link";
import { CartButton } from "@/components/cart/CartButton";
import { Container } from "@/components/ui/Container";
import { SearchBar } from "@/components/store/SearchBar";
import { SearchIcon } from "@/components/ui/icons";
import { listStorefrontCategories } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";

export async function Header() {
  const [categories, settings] = await Promise.all([listStorefrontCategories(), getSettings()]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-bone/85 backdrop-blur">
      <Container className="flex h-16 items-center gap-4">
        <Link href="/" className="font-display text-2xl whitespace-nowrap text-ink">
          {settings.siteName}
        </Link>

        <nav aria-label="Categorías" className="ml-auto hidden items-center gap-6 text-sm md:flex">
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={`/categoria/${category.slug}`}
              className="text-ink-soft transition-colors hover:text-ink"
            >
              {category.name}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-6">
          <SearchBar className="hidden w-56 sm:block" />
          <Link
            href="/buscar"
            aria-label="Buscar productos"
            className="inline-flex size-11 items-center justify-center rounded-full text-ink-soft hover:bg-blush sm:hidden"
          >
            <SearchIcon className="size-5" />
          </Link>
          <CartButton />
        </div>
      </Container>

      <div className="border-t border-line/50 md:hidden">
        <Container className="flex gap-2 overflow-x-auto py-2.5">
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={`/categoria/${category.slug}`}
              className="shrink-0 rounded-full border border-line bg-white/60 px-3.5 py-1.5 text-xs tracking-wide text-ink-soft"
            >
              {category.name}
            </Link>
          ))}
        </Container>
      </div>
    </header>
  );
}
