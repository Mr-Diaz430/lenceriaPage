/**
 * Response security headers (S11).
 *
 * Pure and dependency-free so it can be unit tested and imported by
 * `next.config.ts` at build time. The shipped set is deliberately limited to
 * headers that cannot break rendering:
 *
 * - The app never needs to be framed, so clickjacking is blocked outright.
 * - Browsers only send the origin on cross-origin requests, which keeps
 *   checkout paths and order codes out of third-party referrers.
 * - This shop uses no camera, microphone, geolocation or payment API, so the
 *   matching permissions are disabled at the browser boundary.
 *
 * `Content-Security-Policy` is intentionally NOT part of this map. Next.js
 * serializes inline bootstrap/hydration scripts and Tailwind-injected inline
 * styles, and `res.cloudinary.com` serves product photos, so a strict policy
 * only works with a per-request nonce generated in Proxy. This release adds no
 * Proxy, and an unverified policy would break the admin panel and Cloudinary
 * images on deploy, which is worse than the missing header. The follow-up is
 * recorded in README.md ("Security headers").
 */

/** One response header in the shape `next.config.ts` expects. */
export type SecurityHeader = {
  key: string;
  value: string;
};

/**
 * The security headers to send on every route. Returns a fresh list on every
 * call, so a caller can never mutate shared state.
 */
export function buildSecurityHeaders(): SecurityHeader[] {
  return [
    // Two years, subdomains included. `preload` is left out on purpose: it is a
    // durable owner opt-in, not something this repository can decide.
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "X-Frame-Options", value: "DENY" },
    {
      key: "Permissions-Policy",
      value: "camera=(), geolocation=(), microphone=(), payment=()",
    },
  ];
}
