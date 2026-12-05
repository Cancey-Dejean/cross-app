import type { NextConfig } from "next";

// `*.dev.tsx` files (the design examples) are routes only under `next dev`.
// Production builds do not treat them as pages, so /designs is not shipped.
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  pageExtensions: [...(isDev ? ["dev.tsx"] : []), "tsx", "ts", "jsx", "js"],
  cacheComponents: true,
  partialPrefetching: true,
  // /admin has one page so far. Redirecting here, before the proxy runs, means
  // no page renders only to redirect (ADR 0014).
  async redirects() {
    return [{ source: "/admin", destination: "/admin/embeddings", permanent: false }];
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
