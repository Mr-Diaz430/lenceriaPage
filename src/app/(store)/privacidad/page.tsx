import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { legalFields } from "@/config/legal";
import { legalMarker, renderLegalFields } from "@/lib/legal";

export const metadata = { title: "Política de privacidad" };

export default function PrivacyPage() {
  const seller = renderLegalFields(legalFields);

  return (
    <Container className="max-w-2xl py-12">
      <article className="space-y-5">
        <p className="eyebrow">Legal</p>
        <h1 className="font-display text-3xl text-ink sm:text-4xl">Política de privacidad</h1>
        <p className="text-ink-soft">
          Acá contamos qué datos personales recoge esta tienda, para qué los usa, cuánto tiempo los
          guarda y cómo podés pedir verlos, corregirlos o eliminarlos.
        </p>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Quién trata tus datos</h2>
          <p className="text-ink-soft">El responsable del tratamiento es la tienda:</p>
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
          <h2 className="font-display text-xl text-ink">Qué datos se recogen</h2>
          <p className="text-ink-soft">
            Cuando terminás un pedido guardamos tu nombre y apellido, tu teléfono, el comentario que
            escribas (es opcional) y el detalle de la compra: productos, talles, colores, cantidades,
            total, fecha y estado del pedido.
          </p>
          <p className="text-ink-soft">
            No pedimos documento, dirección ni datos de tarjetas, y el sitio no tiene pasarela de
            pago. Tampoco hay cuentas de usuario para quien compra: no hay contraseñas de clientas.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Qué queda en tu navegador</h2>
          <p className="text-ink-soft">
            El carrito se guarda en el almacenamiento local de tu navegador (localStorage), no en el
            servidor: si borrás los datos del navegador, el carrito se vacía.
          </p>
          <p className="text-ink-soft">
            La única cookie que emite el sitio es la de sesión del panel de administración
            (admin_session). Sirve para mantener abierta la sesión de la tienda, no se usa para
            publicidad ni para perfilarte y no se le instala a quien compra.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Para qué los usamos</h2>
          <p className="text-ink-soft">
            Usamos esos datos sólo para confirmar y entregar el pedido, responderte por WhatsApp,
            coordinar cambios o devoluciones y llevar el registro de las ventas.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Base legal</h2>
          <p className="text-ink-soft">
            La Ley 25.326 de Protección de Datos Personales exige tu consentimiento para tratar tus
            datos personales: lo das al enviar el pedido y podés retirarlo escribiéndonos. El
            tratamiento también es necesario para ejecutar la compra que nos pediste.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cuánto tiempo los guardamos</h2>
          <p className="text-ink-soft">
            Conservamos los datos del pedido durante {legalMarker("Plazo de conservación")}. Después
            los eliminamos o los dejamos sin datos que permitan identificarte, salvo el registro
            mínimo que alguna norma nos obligue a conservar por más tiempo.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cómo ejercés tus derechos</h2>
          <p className="text-ink-soft">
            Podés pedir acceso a los datos que tenemos sobre vos, su rectificación si están
            equivocados o incompletos, su supresión cuando ya no sean necesarios, y oponerte a que los
            usemos (Ley 25.326). Escribinos por WhatsApp o al email de contacto que figura en los
            datos de la tienda, al principio de esta página, y te respondemos por el mismo canal.
          </p>
          <p className="text-ink-soft">
            Si entendés que no tratamos tus datos como corresponde, podés reclamar ante la Agencia de
            Acceso a la Información Pública, que es el organismo de control de la Ley 25.326.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Analítica y terceros</h2>
          <p className="text-ink-soft">
            No usamos herramientas de analítica ni de seguimiento publicitario: no hay Google
            Analytics, píxeles de redes sociales ni scripts de terceros que midan tu navegación. Los
            datos del pedido quedan alojados en la infraestructura que la tienda usa para el sitio y
            su base de datos, y no se venden ni se ceden con fines publicitarios.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-xl text-ink">Cambios en esta política</h2>
          <p className="text-ink-soft">
            Si cambiamos esta política, publicamos la versión nueva en esta misma página. Los
            términos de compra están en{" "}
            <Link href="/terminos" className="underline underline-offset-4 hover:text-gold">
              Términos y condiciones
            </Link>{" "}
            y el canal para revocar una compra, en{" "}
            <Link href="/arrepentimiento" className="underline underline-offset-4 hover:text-gold">
              Arrepentimiento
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
