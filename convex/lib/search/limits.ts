/**
 * Search limits (plan section 11). Each visitor has a budget, all visitors
 * share a larger one, and query embeddings, the only part that costs money
 * per search, have their own. A visitor is a random id the browser keeps for
 * one tab session: it keeps one busy tab from using the shared budget, but it
 * is not a security boundary, since a caller can send a new id each time. The
 * shared limits are what bound the cost.
 */
import { MINUTE, RateLimiter } from "@convex-dev/rate-limiter";

import { components } from "../../_generated/api";

export const SEARCH_LIMITS = {
  /** 10 at once, then one every 3 seconds. */
  visitorSearches: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 10 },
  /** Every visitor together. Sharded so busy minutes don't conflict. */
  allSearches: { kind: "token bucket", rate: 600, period: MINUTE, shards: 10 },
  /** Past this, searches go on with keyword results only. */
  queryEmbeddings: { kind: "token bucket", rate: 300, period: MINUTE, shards: 5 },
} as const;

export const searchLimiter = new RateLimiter(components.rateLimiter, SEARCH_LIMITS);

/** Limit rows older than this are deleted daily. Every limit refills sooner. */
export const KEEP_LIMIT_ROWS_MS = 24 * 60 * 60 * 1000;

const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isVisitorId(value: string) {
  return VISITOR_ID.test(value);
}

/** Whole seconds to wait, at least 1, from the limiter's milliseconds. */
export function waitSeconds(retryAfterMs: number | undefined) {
  return Math.max(1, Math.ceil((retryAfterMs ?? 0) / 1000));
}
