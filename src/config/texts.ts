import { site } from "@/config/site";

/**
 * Institutional copy, single-sourced (S5, T8).
 *
 * These are the texts the storefront shipped with in Stage 1, moved here
 * verbatim so the owner can edit them from the panel without losing the
 * originals. They are what the site shows while no `settings` row overrides
 * them: `src/lib/settings.ts` uses them as the fallback for the editable
 * `site.about` and `site.shipping` keys.
 *
 * Paragraphs are separated by a blank line (`\n\n`), which is how the content
 * pages split them back into `<p>` elements. The store name comes from
 * `src/config/site.ts` at module load, so the default reads exactly as the page
 * did before this task.
 */
export const texts = {
  aboutText: `${site.name} es una tienda de lencería boutique. Elegimos cada prenda pensando en que te sientas cómoda y linda, con talles claros y atención personalizada.

Acá armás tu pedido y después lo terminamos de coordinar por WhatsApp: te respondemos las dudas de talle, confirmamos stock y acordamos la entrega.

Si tenés una consulta, escribinos por WhatsApp y te contestamos a la brevedad.`,
  shippingText: `La entrega y los cambios los coordinamos por WhatsApp cuando confirmás tu pedido, así acordamos el medio y el horario que te queden cómodos.

Antes de comprar podés consultarnos por talles y te ayudamos a elegir.`,
} as const;
