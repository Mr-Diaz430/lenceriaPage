import { site, whatsappDigits } from "@/config/site";
import { formatArs } from "@/lib/money";

/** Contact link for the storefront chrome, optionally prefilled. */
export function whatsappChatUrl(message?: string): string {
  const chatUrl = `https://wa.me/${whatsappDigits(site.whatsappNumber)}`;
  return message ? `${chatUrl}?text=${encodeURIComponent(message)}` : chatUrl;
}

export type OrderMessage = {
  code: string;
  customerName: string;
  totalCents: number;
  items: Array<{
    productName: string;
    size: string;
    color: string | null;
    quantity: number;
    unitPriceCents: number;
  }>;
};

/**
 * The message the shopper sends to confirm the order. Built from the stored order,
 * never from the browser, so it always matches what the owner will see.
 */
export function buildOrderMessage(order: OrderMessage): string {
  const itemLines = order.items.map((item, index) => {
    const variant = [`Talle ${item.size}`, item.color].filter(Boolean).join(" / ");
    const lineTotal = formatArs(item.unitPriceCents * item.quantity);
    return `${index + 1}) ${item.productName} — ${variant} — x${item.quantity} — ${lineTotal}`;
  });

  return [
    `¡Hola ${site.name}! Quiero confirmar este pedido:`,
    "",
    `Pedido: ${order.code}`,
    ...itemLines,
    "",
    `Total: ${formatArs(order.totalCents)}`,
    `A nombre de: ${order.customerName}`,
  ].join("\n");
}
