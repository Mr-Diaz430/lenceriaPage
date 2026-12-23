import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { BubbleIcon } from "@/components/ui/icons";
import { site } from "@/config/site";
import { listStorefrontCategories } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { whatsappChatUrl } from "@/lib/whatsapp";

export async function Footer() {
  const [categories, settings] = await Promise.all([listStorefrontCategories(), getSettings()]);
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-line/70 bg-cream/60">
      <Container className="grid gap-10 py-12 sm:grid-cols-3">
        <div className="space-y-2">
          <p className="font-display text-xl text-ink">{settings.siteName}</p>
          <p className="max-w-xs text-sm text-ink-soft">{site.tagline}</p>
        </div>

        <nav aria-label="Categorías" className="space-y-3">
          <p className="eyebrow">Tienda</p>
          <ul className="space-y-2 text-sm text-ink-soft">
            {categories.map((category) => (
              <li key={category.slug}>
                <Link href={`/categoria/${category.slug}`} className="hover:text-ink">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-3">
          <p className="eyebrow">Ayuda</p>
          <ul className="space-y-2 text-sm text-ink-soft">
            <li>
              <Link href="/quienes-somos" className="hover:text-ink">
                Quiénes somos
              </Link>
            </li>
            <li>
              <Link href="/envios-y-cambios" className="hover:text-ink">
                Envíos y cambios
              </Link>
            </li>
            <li>
              <Link href="/terminos" className="hover:text-ink">
                Términos y condiciones
              </Link>
            </li>
            <li>
              <Link href="/privacidad" className="hover:text-ink">
                Privacidad
              </Link>
            </li>
            <li>
              <Link href="/arrepentimiento" className="hover:text-ink">
                Arrepentimiento
              </Link>
            </li>
          </ul>
          <p className="text-sm text-ink-soft">Armás el pedido acá y lo terminamos de coordinar por WhatsApp.</p>
          <a
            href={whatsappChatUrl(settings.whatsappNumber)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm text-ink hover:text-gold"
          >
            <BubbleIcon className="size-4" />
            {settings.whatsappNumber}
          </a>
        </div>
      </Container>

      <Container className="border-t border-line/70 py-5 text-xs text-ink-soft/70">
        © {year} {settings.siteName} · Todos los precios están expresados en pesos argentinos.
      </Container>
    </footer>
  );
}
