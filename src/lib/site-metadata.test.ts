import { describe, expect, it } from "vitest";
import { site } from "@/config/site";
import { buildSiteMetadata } from "./site-metadata";

describe("buildSiteMetadata", () => {
  it("builds the title and template from the settings shop name", () => {
    const metadata = buildSiteMetadata({ siteName: "Boutique Luna" });

    expect(metadata.title).toEqual({
      default: `Boutique Luna — ${site.tagline}`,
      template: "%s — Boutique Luna",
    });
    expect(metadata.description).toBe(site.description);
  });

  it("falls back to the static default when settings are unavailable", () => {
    const fallback = {
      default: `${site.name} — ${site.tagline}`,
      template: `%s — ${site.name}`,
    };

    expect(buildSiteMetadata(undefined).title).toEqual(fallback);
    expect(buildSiteMetadata(null).title).toEqual(fallback);
    expect(buildSiteMetadata({}).title).toEqual(fallback);
    expect(buildSiteMetadata({ siteName: "   " }).title).toEqual(fallback);
  });
});
