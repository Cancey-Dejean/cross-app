import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  // The web app's `@/` imports, as in tsconfig.json.
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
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
