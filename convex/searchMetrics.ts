/**
 * Search metrics (ADR 0015, P8.3): counts by UTC hour, written once per
 * search by `search:search` and read with
 *
 *   npx convex run searchMetrics:summary '{"days": 7}'
 *
 * Nothing here receives the query, the visitor, the address or the results.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import {
  addCounts,
  addSearch,
  countsOf,
  DAY_MS,
  emptyCounts,
  hourOf,
  KEEP_METRICS_DAYS,
  latencyAtMost,
  MAX_SUMMARY_DAYS,
  type MetricCounts,
  METRIC_SHARDS,
  searchOutcome,
} from "./lib/search/metrics";

/** Adds one search to this hour's counts, on a shard chosen at random. */
export const record = internalMutation({
  args: { outcome: searchOutcome, latencyMs: v.number(), at: v.optional(v.number()) },
  handler: async (ctx, { outcome, latencyMs, at }) => {
    const hour = hourOf(at ?? Date.now());
    const shard = Math.floor(Math.random() * METRIC_SHARDS);
    const row = await ctx.db
      .query("searchMetrics")
      .withIndex("by_hour_and_shard", (q) => q.eq("hour", hour).eq("shard", shard))
      .unique();
    if (row) {
      await ctx.db.patch(row._id, addSearch(countsOf(row), outcome, latencyMs));
    } else {
      await ctx.db.insert("searchMetrics", {
        hour,
        shard,
        ...addSearch(emptyCounts(), outcome, latencyMs),
      });
    }
  },
});

type Summary = MetricCounts & {
  /** Milliseconds that half and 95% of searches took at most; `null` past 10 s. */
  p50AtMostMs: number | null;
  p95AtMostMs: number | null;
};

function summarize(counts: MetricCounts): Summary {
  return {
    ...counts,
    p50AtMostMs: latencyAtMost(counts.latency, 0.5),
    p95AtMostMs: latencyAtMost(counts.latency, 0.95),
  };
}

/**
 * The counts for the last `days` whole UTC days and today so far: in all, and
 * day by day. Latency is given as buckets, so percentiles are upper bounds.
 */
export const summary = internalQuery({
  args: { days: v.optional(v.number()), now: v.optional(v.number()) },
  handler: async (ctx, { days = 7, now }) => {
    if (!Number.isInteger(days) || days < 1 || days > MAX_SUMMARY_DAYS) {
      throw new Error(`Ask for 1 to ${MAX_SUMMARY_DAYS} days, not ${days}`);
    }
    const today = Math.floor((now ?? Date.now()) / DAY_MS) * DAY_MS;
    const from = today - days * DAY_MS;
    const rows = await ctx.db
      .query("searchMetrics")
      .withIndex("by_hour_and_shard", (q) => q.gte("hour", from))
      .collect();
    const byDay = new Map<number, MetricCounts>();
    for (const row of rows) {
      const day = Math.floor(row.hour / DAY_MS) * DAY_MS;
      byDay.set(day, addCounts(byDay.get(day) ?? emptyCounts(), countsOf(row)));
    }
    const total = [...byDay.values()].reduce(addCounts, emptyCounts());
    return {
      from: new Date(from).toISOString(),
      total: summarize(total),
      days: [...byDay.entries()]
        .sort(([a], [b]) => a - b)
        .map(([day, counts]) => ({
          day: new Date(day).toISOString().slice(0, 10),
          ...summarize(counts),
        })),
    };
  },
});

const CLEAR_BATCH = 500;

/** Deletes counts older than `KEEP_METRICS_DAYS` (`convex/crons.ts`). */
export const clearOld = internalMutation({
  args: { now: v.optional(v.number()) },
  handler: async (ctx, { now }) => {
    const before = (now ?? Date.now()) - KEEP_METRICS_DAYS * DAY_MS;
    const rows = await ctx.db
      .query("searchMetrics")
      .withIndex("by_hour_and_shard", (q) => q.lt("hour", before))
      .take(CLEAR_BATCH);
    for (const row of rows) await ctx.db.delete(row._id);
    if (rows.length === CLEAR_BATCH) {
      await ctx.scheduler.runAfter(0, internal.searchMetrics.clearOld, { now });
    }
    return rows.length;
  },
});
