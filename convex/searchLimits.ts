/**
 * Admission for the public search (`convex/lib/search/limits.ts`). Nothing
 * here sees the query: limits are kept by visitor id and by name only.
 */
import { ConvexError, v } from "convex/values";

import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { RateLimited } from "./lib/search/errors";
import {
  isVisitorId,
  KEEP_LIMIT_ROWS_MS,
  searchLimiter,
  waitSeconds,
} from "./lib/search/limits";

/**
 * Takes one search from the visitor's budget and one from the shared one, or
 * throws `rate-limited` with the wait. Throwing undoes both, so a refused
 * search costs nothing.
 */
export const admitSearch = internalMutation({
  args: { visitor: v.string() },
  handler: async (ctx, { visitor }) => {
    if (!isVisitorId(visitor)) throw new Error("Invalid visitor id");
    for (const status of [
      await searchLimiter.limit(ctx, "visitorSearches", { key: visitor }),
      await searchLimiter.limit(ctx, "allSearches"),
    ]) {
      if (!status.ok) {
        const data: RateLimited = {
          code: "rate-limited",
          retryAfterSeconds: waitSeconds(status.retryAfter),
        };
        throw new ConvexError(data);
      }
    }
  },
});

/** Whether one more query may be embedded now. */
export const admitQueryEmbedding = internalMutation({
  args: {},
  handler: async (ctx): Promise<boolean> =>
    (await searchLimiter.limit(ctx, "queryEmbeddings")).ok,
});

/** Deletes limit rows created more than a day ago (`convex/crons.ts`). */
export const clearOld = internalMutation({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(components.rateLimiter.lib.clearAll, {
      before: Date.now() - KEEP_LIMIT_ROWS_MS,
    });
  },
});
