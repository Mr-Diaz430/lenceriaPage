import { site, whatsappDigits } from "@/config/site";

/** Contact link for the storefront chrome, optionally prefilled. */
export function whatsappChatUrl(message?: string): string {
  const chatUrl = `https://wa.me/${whatsappDigits(site.whatsappNumber)}`;
  return message ? `${chatUrl}?text=${encodeURIComponent(message)}` : chatUrl;
}
