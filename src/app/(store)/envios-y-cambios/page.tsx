import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { getSettings } from "@/lib/settings";
import { whatsappChatUrl } from "@/lib/whatsapp";

export const metadata = { title: "Envíos y cambios" };

export default async function ShippingPage() {
  const settings = await getSettings();
  const chatUrl = whatsappChatUrl(
    settings.whatsappNumber,
    "¡Hola! Quería consultar por envíos y cambios.",
  );

  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">Ayuda</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Envíos y cambios</h1>
        {settings.shippingText.split(/\n{2,}/).map((paragraph) => (
          <p key={paragraph} className="text-ink-soft">
            {paragraph}
          </p>
        ))}
        <a
          href={chatUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm text-ink underline underline-offset-4 hover:text-gold"
        >
          Escribinos por WhatsApp ({settings.whatsappNumber})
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
