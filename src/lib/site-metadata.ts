import type { Metadata } from "next";
import { site } from "@/config/site";

/**
 * The slice of the editable settings this module needs. A full `Settings`
 * object from `src/lib/settings.ts` is assignable, but the type stays local so
 * this derivation is a pure function with no server-only import.
 */
export type SiteMetadataSettings = { siteName?: string | null };

/**
 * Root metadata derived from the editable shop name (S4). The caller reads the
 * settings store once and passes the result here; a missing, blank or otherwise
 * unavailable value keeps the provisional `src/config/site.ts` name so the
 * title never collapses to an empty string. Kept pure so the rule is testable
 * without a database.
 */
export function buildSiteMetadata(settings?: SiteMetadataSettings | null): Metadata {
  const name = settings?.siteName?.trim() || site.name;

  return {
    title: {
      default: `${name} — ${site.tagline}`,
      template: `%s — ${name}`,
    },
    description: site.description,
  };
}
