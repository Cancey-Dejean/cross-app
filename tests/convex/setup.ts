import { convexTest } from "convex-test";

import schema from "../../convex/schema";

declare global {
  interface ImportMeta {
    glob(pattern: string): Record<string, () => Promise<unknown>>;
  }
}

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

/** An empty in-memory database. It does not enforce size or time limits. */
export function testBackend() {
  return convexTest(schema, modules);
}
