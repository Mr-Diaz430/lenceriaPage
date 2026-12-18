import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { site } from "@/config/site";
import { whatsappChatUrl } from "@/lib/whatsapp";

export const metadata = { title: "Envíos y cambios" };

export default function ShippingPage() {
  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">Ayuda</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Envíos y cambios</h1>
        <p className="text-ink-soft">
          La entrega y los cambios los coordinamos por WhatsApp cuando confirmás tu pedido, así
          acordamos el medio y el horario que te queden cómodos.
        </p>
        <p className="text-ink-soft">
          Antes de comprar podés consultarnos por talles y te ayudamos a elegir.
        </p>
        <a
          href={whatsappChatUrl("¡Hola! Quería consultar por envíos y cambios.")}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm text-ink underline underline-offset-4 hover:text-gold"
        >
          Escribinos por WhatsApp ({site.whatsappNumber})
        </a>
        <p className="text-xs text-ink-soft/70">
          <Link href="/" className="underline underline-offset-4">
            Volver a la tienda
          </Link>
        </p>
      </article>
    </Container>
  );
}
