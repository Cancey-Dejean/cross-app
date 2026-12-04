import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import { defineApp } from "convex/server";

const app = defineApp();
// Search limits (`convex/lib/search/limits.ts`).
app.use(rateLimiter);

export default app;
