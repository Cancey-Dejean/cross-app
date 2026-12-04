import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";

import schema from "../../convex/schema";

// `import.meta.glob` is typed by the rate limiter's test helper, which
// references Vite's client types.
const modules = import.meta.glob("../../convex/**/*.{ts,js}");

/**
 * An empty in-memory database, with the components `convex/convex.config.ts`
 * installs. It does not enforce size or time limits.
 */
export function testBackend() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}
