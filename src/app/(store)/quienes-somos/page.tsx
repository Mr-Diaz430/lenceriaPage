import { Container } from "@/components/ui/Container";
import { site } from "@/config/site";

export const metadata = { title: "Quiénes somos" };

export default function AboutPage() {
  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">La tienda</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Quiénes somos</h1>
        <p className="text-ink-soft">
          {site.name} es una tienda de lencería boutique. Elegimos cada prenda pensando en que te
          sientas cómoda y linda, con talles claros y atención personalizada.
        </p>
        <p className="text-ink-soft">
          Acá armás tu pedido y después lo terminamos de coordinar por WhatsApp: te respondemos las
          dudas de talle, confirmamos stock y acordamos la entrega.
        </p>
        <p className="text-sm text-ink-soft/70">
          Si tenés una consulta, escribinos por WhatsApp y te contestamos a la brevedad.
        </p>
      </article>
    </Container>
  );
}
