import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { legalFields } from "@/config/legal";
import { renderLegalFields } from "@/lib/legal";
import { getSettings } from "@/lib/settings";
import { whatsappChatUrl } from "@/lib/whatsapp";

export const metadata = { title: "Arrepentimiento" };

export default async function WithdrawalPage() {
  const settings = await getSettings();
  const seller = renderLegalFields(legalFields);
  const chatUrl = whatsappChatUrl(
    settings.whatsappNumber,
    "¡Hola! Quiero ejercer el derecho de revocación (arrepentimiento) de una compra.",
  );

  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">Legal</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Derecho de revocación</h1>
        <p className="text-ink-soft">
          Si compraste a distancia, sin ir a un local, podés arrepentirte de la compra y pedir que te
          devolvamos lo que pagaste. Es el derecho de revocación del art. 34 de la Ley 24.240; la
          Resolución 424/2020 regula cómo se ejerce en las ventas a distancia.
        </p>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cuánto tiempo tenés</h2>
          <p className="text-ink-soft">
            Diez (10) días corridos contados desde que recibís el producto o desde que se celebra el
            contrato, lo que ocurra último. No tenés que explicar el motivo y no se te puede imponer
            ninguna penalidad por arrepentirte.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cómo lo ejercés en esta tienda</h2>
          <p className="text-ink-soft">
            El canal de la tienda es WhatsApp. En el sitio no hay formulario: nos escribís por
            WhatsApp desde el mismo número con el que hiciste el pedido y nos pedís la revocación.
          </p>
          <a
            href={chatUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-sm text-ink underline underline-offset-4 hover:text-gold"
          >
            Escribinos por WhatsApp ({settings.whatsappNumber})
          </a>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Qué tenés que enviar</h2>
          <ul className="list-disc space-y-1 pl-5 text-ink-soft">
            <li>Tu nombre y apellido.</li>
            <li>
              El código del pedido (por ejemplo, LB-7QK4M2). Si no lo tenés a mano, alcanza con el
              teléfono desde el que hiciste el pedido.
            </li>
            <li>Qué producto o productos querés devolver.</li>
            <li>Que querés revocar la compra.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Qué pasa después</h2>
          <ol className="list-decimal space-y-1 pl-5 text-ink-soft">
            <li>Te confirmamos la recepción del pedido de revocación por el mismo chat.</li>
            <li>
              Coordinamos por WhatsApp la devolución del producto: cómo lo entregás y en qué momento.
            </li>
            <li>
              Cuando lo recibimos, coordinamos la devolución de lo que pagaste por el mismo medio de
              pago que usaste.
            </li>
            <li>
              Guardá la conversación: el mensaje de WhatsApp queda como constancia del pedido de
              revocación.
            </li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Datos de la tienda</h2>
          <dl className="space-y-1 text-sm text-ink-soft">
            {seller.map((field) => (
              <div key={field.label} className="flex flex-wrap gap-x-2">
                <dt className="text-ink">{field.label}:</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-ink-soft">
            Los términos de compra están en{" "}
            <Link href="/terminos" className="underline underline-offset-4 hover:text-gold">
              Términos y condiciones
            </Link>{" "}
            y los datos personales en la{" "}
            <Link href="/privacidad" className="underline underline-offset-4 hover:text-gold">
              Política de privacidad
            </Link>
            .
          </p>
        </section>

        <p className="text-xs text-ink-soft/70">
          <Link href="/" className="underline underline-offset-4">
            Volver a la tienda
          </Link>
        </p>
      </article>
    </Container>
  );
}
