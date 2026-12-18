/**
 * Provisional store configuration.
 *
 * Every value below is a placeholder the project owner supplied to unblock
 * Stage 1 (S4): none of it reflects the real client brand yet. The brand name,
 * copy, categories and WhatsApp number are meant to be edited later from the
 * admin panel (Stage 2/3), so this module stays the single place where the
 * provisional values live until then (S5). The palette lives in the design
 * tokens of `src/app/globals.css`.
 */
export const site = {
  name: "LenceriaWeb",
  tagline: "Lencería boutique",
  description:
    "Lencería boutique: conjuntos, corpiños, bombachas y pijamas. Elegí tus talles y coordinamos la compra por WhatsApp.",
  locale: "es-AR",
  currency: "ARS",
  /** Provisional WhatsApp number where orders are confirmed. */
  whatsappNumber: "+543814728682",
} as const;

/** WhatsApp numbers are used digits-only in `wa.me` deep links. */
export function whatsappDigits(phoneNumber: string = site.whatsappNumber): string {
  return phoneNumber.replace(/\D/g, "");
}
