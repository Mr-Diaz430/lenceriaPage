import type { MetadataRoute } from "next";
import { siteBaseUrl } from "@/lib/sitemap";

/**
 * `/robots.txt` (T17, S18). Everything the storefront indexes is allowed; the
 * admin panel, the cart and checkout flow and the per-order page are not public
 * surfaces, so they are disallowed. The generated sitemap is referenced by its
 * absolute URL.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = siteBaseUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/carrito", "/checkout", "/pedido"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
