import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // Convex functions run in an edge-like runtime.
    environment: "edge-runtime",
    // Components ship test helpers as source that Vite must transform.
    server: {
      deps: { inline: ["convex-test", "@convex-dev/rate-limiter", "@convex-dev/batch-worker"] },
    },
  },
});
