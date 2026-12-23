import { describe, expect, it } from "vitest";
// Documented in this Next version (`next-config-js/index.md` > Unit Testing):
// runs `next.config.ts` `headers()` through the same `loadCustomRoutes` →
// routes-manifest pipeline the server uses and returns a `NextResponse` with
// the matched headers, which is the closest this runner gets to a real
// response (Vitest does not run the App Router runtime).
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import nextConfig from "../../next.config";
import { buildSecurityHeaders, type SecurityHeader } from "./security-headers";

/** Collapses the header list into a lookup a test can assert against by name. */
function asMap(headers: SecurityHeader[]): Map<string, string> {
  return new Map(headers.map((header) => [header.key, header.value]));
}

describe("buildSecurityHeaders", () => {
  it("pins HTTPS for two years and covers subdomains (HSTS)", () => {
    expect(asMap(buildSecurityHeaders()).get("Strict-Transport-Security")).toBe(
      "max-age=63072000; includeSubDomains",
    );
  });

  it("stops the browser from MIME-sniffing a response into a script", () => {
    expect(asMap(buildSecurityHeaders()).get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("limits the referrer to the origin on cross-origin requests", () => {
    expect(asMap(buildSecurityHeaders()).get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin",
    );
  });

  it("refuses to be framed (clickjacking)", () => {
    expect(asMap(buildSecurityHeaders()).get("X-Frame-Options")).toBe("DENY");
  });

  it("disables browser features this shop never uses", () => {
    const policy = asMap(buildSecurityHeaders()).get("Permissions-Policy");
    expect(policy).toBeDefined();
    for (const feature of ["camera", "geolocation", "microphone", "payment"]) {
      expect(policy).toContain(`${feature}=()`);
    }
  });

  it("ships no Content-Security-Policy until a nonce makes one safe to verify", () => {
    // Documented follow-up: a strict CSP needs a per-request nonce from Proxy,
    // which this release does not add; an unverified policy is worse than none.
    expect(asMap(buildSecurityHeaders()).has("Content-Security-Policy")).toBe(false);
  });

  it("returns an independent, duplicate-free list on every call", () => {
    const first = buildSecurityHeaders();
    const second = buildSecurityHeaders();

    expect(first).not.toBe(second);
    expect(new Set(first.map((header) => header.key)).size).toBe(first.length);
  });
});

describe("next.config headers wiring", () => {
  it("applies the security header map to every route", async () => {
    const rules = await nextConfig.headers?.();

    expect(rules).toEqual([{ source: "/:path*", headers: buildSecurityHeaders() }]);
  });

  it("sends the security headers on a response for the storefront and the admin panel", async () => {
    const expected = buildSecurityHeaders();

    for (const pathname of [
      "/", // storefront home
      "/producto/encaje", // product detail
      "/categoria/lenceria", // category listing
      "/carrito",
      "/checkout",
      "/admin", // admin panel
      "/admin/login",
      "/admin/productos",
    ]) {
      const response = await unstable_getResponseFromNextConfig({
        url: `https://lenceria.example${pathname}`,
        nextConfig,
      });

      for (const header of expected) {
        expect(
          response.headers.get(header.key),
          `${pathname} must send ${header.key}`,
        ).toBe(header.value);
      }
    }
  });

  it("keeps the Cloudinary remote pattern any future CSP must agree with", () => {
    expect(nextConfig.images?.remotePatterns).toEqual([
      { protocol: "https", hostname: "res.cloudinary.com" },
    ]);
  });
});
