import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { legalFields } from "@/config/legal";
import { renderLegalFields } from "@/lib/legal";

export const metadata = { title: "Términos y condiciones" };

export default function TermsPage() {
  const seller = renderLegalFields(legalFields);

  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">Legal</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Términos y condiciones</h1>
        <p className="text-ink-soft">
          Estos son los términos que aplican cuando comprás en esta tienda. Al armar un pedido los
          aceptás.
        </p>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Quién vende</h2>
          <p className="text-ink-soft">La tienda de este sitio vende bajo los siguientes datos:</p>
          <dl className="space-y-1 text-sm text-ink-soft">
            {seller.map((field) => (
              <div key={field.label} className="flex flex-wrap gap-x-2">
                <dt className="text-ink">{field.label}:</dt>
                <dd>{field.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Qué se vende</h2>
          <p className="text-ink-soft">
            Vendemos lencería: conjuntos, corpiños, bombachas y pijamas. Cada producto se publica con
            sus talles, colores y precio, y las fotos son las que la tienda muestra en el catálogo.
            Si lo que recibís no coincide con lo publicado, escribinos y lo resolvemos.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Precios y stock</h2>
          <p className="text-ink-soft">
            Los precios están expresados en pesos argentinos (ARS) y son los que muestra el catálogo
            cuando armás el pedido. El stock que ves es el último que la tienda cargó: lo confirmamos
            por WhatsApp antes de cerrar la compra. Si un producto no está disponible te lo avisamos
            en esa conversación y no se cobra. Los precios pueden cambiar; el que vale es el que la
            tienda te confirma por WhatsApp.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cómo se cierra la compra</h2>
          <p className="text-ink-soft">
            Armás el pedido en el sitio, dejás tu nombre y tu teléfono, y el pedido queda registrado
            con un código. La venta se cierra en la conversación de WhatsApp, donde confirmamos
            stock, precio, forma de pago y entrega. El sitio no tiene pasarela de pago: no procesa
            pagos ni guarda datos de tarjetas.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Envíos</h2>
          <p className="text-ink-soft">
            La entrega se coordina por WhatsApp al confirmar el pedido, y ahí acordamos el medio y el
            horario que te queden cómodos. El detalle está en{" "}
            <Link href="/envios-y-cambios" className="underline underline-offset-4 hover:text-gold">
              Envíos y cambios
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cambios y devoluciones</h2>
          <p className="text-ink-soft">
            Los cambios y las devoluciones se coordinan por WhatsApp con la tienda, con el detalle
            que figura en{" "}
            <Link href="/envios-y-cambios" className="underline underline-offset-4 hover:text-gold">
              Envíos y cambios
            </Link>
            . Si compraste a distancia y te arrepentís, además tenés el derecho de revocación que se
            explica abajo.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Derecho de revocación</h2>
          <p className="text-ink-soft">
            En las compras a distancia podés revocar la compra dentro de los diez (10) días corridos
            contados desde que recibís el producto o desde que se celebra el contrato, lo que ocurra
            último (Ley 24.240, art. 34). No tenés que explicar el motivo y no se te puede imponer
            ninguna penalidad. El canal para ejercerlo, qué tenés que enviar y qué pasa después están
            en{" "}
            <Link href="/arrepentimiento" className="underline underline-offset-4 hover:text-gold">
              Arrepentimiento
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Datos personales</h2>
          <p className="text-ink-soft">
            Los datos que dejás al hacer un pedido se tratan como se describe en la{" "}
            <Link href="/privacidad" className="underline underline-offset-4 hover:text-gold">
              Política de privacidad
            </Link>
            .
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Ley aplicable</h2>
          <p className="text-ink-soft">
            Estos términos se rigen por las leyes de la República Argentina, en particular la Ley
            24.240 de Defensa del Consumidor. Lo que no esté previsto acá se resuelve según esa
            normativa y la que resulte aplicable. La jurisdicción es la que figura en los datos del
            vendedor, al principio de esta página.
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
