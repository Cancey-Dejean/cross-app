import type { NextConfig } from "next";

// `*.dev.tsx` files (the design examples) are routes only under `next dev`.
// Production builds do not treat them as pages, so /designs is not shipped.
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  pageExtensions: [...(isDev ? ["dev.tsx"] : []), "tsx", "ts", "jsx", "js"],
  cacheComponents: true,
  partialPrefetching: true,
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
