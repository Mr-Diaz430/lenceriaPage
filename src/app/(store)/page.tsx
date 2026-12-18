import Link from "next/link";
import { ProductGrid } from "@/components/store/ProductGrid";
import { buttonClass } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { listProducts, listStorefrontCategories } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { whatsappChatUrl } from "@/lib/whatsapp";

const NOVEDADES_COUNT = 8;

export default async function HomePage() {
  const [categories, products, settings] = await Promise.all([
    listStorefrontCategories(),
    listProducts({ sort: "novedades" }),
    getSettings(),
  ]);

  const novedades = products.slice(0, NOVEDADES_COUNT);
  const featuredCategory = categories.find((category) => category.productCount > 0);

  return (
    <>
      <section className="border-b border-line/60 bg-linear-to-b from-blush/70 via-cream to-bone">
        <Container className="grid gap-10 py-14 sm:py-20 md:grid-cols-2 md:items-center">
          <div className="space-y-6">
            <p className="eyebrow">Nueva temporada</p>
            <h1 className="font-display text-4xl leading-[1.05] text-ink sm:text-5xl md:text-6xl">
              Lencería que se siente <span className="text-rose-deep italic">como tuya</span>
            </h1>
            <p className="max-w-md text-ink-soft">
              Elegí tus talles, armá tu pedido y lo terminamos de coordinar por WhatsApp. Simple,
              sin vueltas.
            </p>
            <div className="flex flex-wrap gap-3">
              {featuredCategory ? (
                <Link
                  href={`/categoria/${featuredCategory.slug}`}
                  className={buttonClass("primary", "lg")}
                >
                  Ver {featuredCategory.name.toLowerCase()}
                </Link>
              ) : null}
              <Link href="/buscar" className={buttonClass("secondary", "lg")}>
                Buscar un producto
              </Link>
            </div>
          </div>

          <div className="relative hidden aspect-4/5 w-full max-w-sm justify-self-end md:block">
            <div className="absolute inset-0 rounded-[2rem] bg-linear-to-br from-blush via-cream to-beige shadow-soft" />
            <div className="absolute inset-4 rounded-[1.6rem] border border-gold/30" />
            <p className="absolute inset-x-9 bottom-10 font-display text-2xl leading-tight text-ink/80">
              Piezas elegidas para el día a día, pensadas para vos.
            </p>
          </div>
        </Container>
      </section>

      <Container className="py-14">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl text-ink sm:text-3xl">Categorías</h2>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {categories.map((category) => (
            <li key={category.slug}>
              <Link
                href={`/categoria/${category.slug}`}
                className="flex h-28 flex-col justify-between rounded-2xl border border-line bg-white/60 p-4 transition-colors hover:border-gold/60"
              >
                <span className="font-display text-lg text-ink">{category.name}</span>
                <span className="text-xs tracking-wide text-ink-soft/70">
                  {category.productCount === 1 ? "1 producto" : `${category.productCount} productos`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>

      <Container className="pb-14">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl text-ink sm:text-3xl">Novedades</h2>
          {featuredCategory ? (
            <Link
              href={`/categoria/${featuredCategory.slug}`}
              className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink"
            >
              Ver todo
            </Link>
          ) : null}
        </div>
        <div className="mt-6">
          <ProductGrid products={novedades} />
        </div>
      </Container>

      <Container className="pb-16">
        <div className="flex flex-col items-start gap-4 rounded-3xl bg-ink px-6 py-8 text-bone sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-display text-2xl">¿Dudas con el talle?</p>
            <p className="text-sm text-bone/70">
              Escribinos y te ayudamos a elegir antes de comprar.
            </p>
          </div>
          <a
            href={whatsappChatUrl(settings.whatsappNumber, "¡Hola! Quería consultar por un talle.")}
            target="_blank"
            rel="noreferrer"
            className={buttonClass("gold", "lg")}
          >
            Escribir por WhatsApp
          </a>
        </div>
      </Container>
    </>
  );
}
