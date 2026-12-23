import { eq } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { getDb } from "@/db";
import { products } from "@/db/schema";
import { listStorefrontCategories } from "@/lib/catalog";
import { buildSitemapEntries, siteBaseUrl } from "@/lib/sitemap";

/**
 * `/sitemap.xml` (T17, S18). Built from the live catalog on every request, so a
 * product or category change is reflected without editing a file or redeploying.
 * The rest of the catalog renders per request for the same reason, and staying
 * dynamic keeps the Vercel build from needing a database connection.
 *
 * Categories come from `listStorefrontCategories`, the storefront helper that
 * already keeps archived categories out (S1). Only `active` products are listed;
 * the query mirrors `listProducts`, which does not expose `created_at`, so the
 * sitemap can carry a real `lastModified`.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [productRows, categories] = await Promise.all([
    getDb()
      .select({ slug: products.slug, updatedAt: products.createdAt })
      .from(products)
      .where(eq(products.status, "active")),
    listStorefrontCategories(),
  ]);

  return buildSitemapEntries({
    baseUrl: siteBaseUrl(),
    products: productRows,
    categories,
  });
}
