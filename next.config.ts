import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Catalog data (stock and prices) must be fresh while someone is buying, so
  // routes render per request. Cache Components stays off until the catalog has
  // real traffic that justifies a caching strategy.
  cacheComponents: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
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
