import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { formatArs } from "@/lib/money";
import { getOrderByCode } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { buildOrderMessage, whatsappChatUrl } from "@/lib/whatsapp";

type OrderPageProps = { params: Promise<{ code: string }> };

export const metadata: Metadata = { title: "Tu pedido" };

export default async function OrderPage({ params }: OrderPageProps) {
  const { code } = await params;
  const order = await getOrderByCode(code);
  if (!order) notFound();

  const settings = await getSettings();
  const firstName = order.customerName.split(" ")[0] || order.customerName;
  const message = buildOrderMessage(order, settings.siteName);

  return (
    <Container className="py-12">
      <div className="mx-auto max-w-xl space-y-8">
        <header className="space-y-2 text-center">
          <p className="eyebrow">Pedido guardado</p>
          <h1 className="font-display text-3xl text-ink">¡Listo, {firstName}!</h1>
          <p className="text-sm text-ink-soft">
            Guardamos tu pedido <span className="font-medium text-ink">{order.code}</span>. Confirmalo
            por WhatsApp y lo preparamos.
          </p>
        </header>

        <ul className="divide-y divide-line/70 rounded-2xl border border-line bg-white/60 px-4">
          {order.items.map((item) => (
            <li key={`${item.productSlug}-${item.size}-${item.color ?? "unico"}`} className="flex justify-between gap-4 py-4">
              <div className="space-y-1">
                <p className="font-display text-base text-ink">{item.productName}</p>
                <p className="text-xs text-ink-soft/80">
                  {["Talle " + item.size, item.color].filter(Boolean).join(" · ")} · x{item.quantity}
                </p>
              </div>
              <p className="shrink-0 text-sm text-ink tabular-nums">
                {formatArs(item.unitPriceCents * item.quantity)}
              </p>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between border-t border-line pt-4">
          <span className="text-sm text-ink-soft">Total</span>
          <span className="font-display text-2xl text-ink tabular-nums">
            {formatArs(order.totalCents)}
          </span>
        </div>

        <a
          href={whatsappChatUrl(settings.whatsappNumber, message)}
          target="_blank"
          rel="noreferrer"
          className={buttonClass("gold", "lg", "w-full")}
        >
          Confirmar por WhatsApp
        </a>

        <p className="text-center text-xs text-ink-soft/70">
          El pedido queda pendiente hasta que lo confirmemos por WhatsApp.
        </p>

        <div className="text-center">
          <Link href="/" className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink">
            Volver a la tienda
          </Link>
        </div>
      </div>
    </Container>
  );
}
