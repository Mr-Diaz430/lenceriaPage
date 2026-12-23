import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Catalog data (stock and prices) must be fresh while someone is buying, so
  // routes render per request. Cache Components stays off until the catalog has
  // real traffic that justifies a caching strategy.
  cacheComponents: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  // Response hardening (S11). The header map is a pure function in
  // `src/lib/security-headers.ts` so it can be unit tested; a future CSP must
  // keep agreeing with the Cloudinary `remotePatterns` above.
  headers() {
    return [{ source: "/:path*", headers: buildSecurityHeaders() }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
