/**
 * Admission for the public search (`convex/lib/search/limits.ts`). Nothing
 * here sees the query: limits are kept by visitor id, by a keyed hash of the
 * IP address and by name only.
 */
import { ConvexError, v } from "convex/values";

import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { RateLimited } from "./lib/search/errors";
import { isAddressKey } from "./lib/search/gateway";
import {
  isVisitorId,
  KEEP_LIMIT_ROWS_MS,
  searchLimiter,
  waitSeconds,
} from "./lib/search/limits";

/**
 * Takes one search from the visitor's budget, the address's when it is known,
 * and the shared one, or throws `rate-limited` with the wait. Throwing undoes
 * them all, so a refused search costs nothing. The address is unknown only
 * where the web app is not on Vercel, as in development (ADR 0015).
 */
export const admitSearch = internalMutation({
  args: { visitor: v.string(), address: v.optional(v.string()) },
  handler: async (ctx, { visitor, address }) => {
    if (!isVisitorId(visitor)) throw new Error("Invalid visitor id");
    if (address !== undefined && !isAddressKey(address)) throw new Error("Invalid address key");
    for (const status of [
      await searchLimiter.limit(ctx, "visitorSearches", { key: visitor }),
      ...(address === undefined
        ? []
        : [await searchLimiter.limit(ctx, "addressSearches", { key: address })]),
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
