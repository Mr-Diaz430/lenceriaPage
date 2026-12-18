import { formatArs } from "@/lib/money";

/**
 * Normalises a phone number for a `wa.me` deep link the same way the rest of the
 * project does: keep the digits, drop `+`, spaces, dashes and parentheses. The
 * number is always passed in, so this module never reaches into `src/config/site.ts`.
 */
function digitsOnly(phoneNumber: string): string {
  return phoneNumber.replace(/\D/g, "");
}

/**
 * Contact link for the storefront chrome, optionally prefilled. The store's
 * number comes from the settings reader at the call site (S5), never from the
 * code default.
 */
export function whatsappChatUrl(phoneNumber: string, message?: string): string {
  const chatUrl = `https://wa.me/${digitsOnly(phoneNumber)}`;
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
 * never from the browser, so it always matches what the owner will see. The store
 * name comes from the settings reader at the call site (S5).
 */
export function buildOrderMessage(order: OrderMessage, storeName: string): string {
  const itemLines = order.items.map((item, index) => {
    const variant = [`Talle ${item.size}`, item.color].filter(Boolean).join(" / ");
    const lineTotal = formatArs(item.unitPriceCents * item.quantity);
    return `${index + 1}) ${item.productName} — ${variant} — x${item.quantity} — ${lineTotal}`;
  });

  return [
    `¡Hola ${storeName}! Quiero confirmar este pedido:`,
    "",
    `Pedido: ${order.code}`,
    ...itemLines,
    "",
    `Total: ${formatArs(order.totalCents)}`,
    `A nombre de: ${order.customerName}`,
  ].join("\n");
}
