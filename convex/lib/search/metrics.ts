/**
 * Search metrics (plan section 11; ADR 0015, P8.3): hourly counts of how
 * searches went, with no query, visitor, address or result. Kept for
 * `KEEP_METRICS_DAYS`, then deleted.
 */
import type { Infer } from "convex/values";
import { v } from "convex/values";

/** Upper bounds of the latency buckets; a last bucket holds anything slower. */
export const LATENCY_BOUNDS_MS = [100, 250, 500, 1_000, 2_000, 5_000, 10_000] as const;

/** Rows per hour; one search writes one of them, chosen at random. */
export const METRIC_SHARDS = 8;

export const KEEP_METRICS_DAYS = 90;

/** The most days `searchMetrics:summary` adds up at once. */
export const MAX_SUMMARY_DAYS = 31;

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export function hourOf(time: number) {
  return Math.floor(time / HOUR_MS) * HOUR_MS;
}

export function latencyBucket(ms: number) {
  const index = LATENCY_BOUNDS_MS.findIndex((bound) => ms <= bound);
  return index === -1 ? LATENCY_BOUNDS_MS.length : index;
}

export const searchOutcome = v.union(
  v.object({ kind: v.literal("reference") }),
  v.object({
    kind: v.literal("ranked"),
    mode: v.union(v.literal("hybrid"), v.literal("keyword")),
    degradedReason: v.optional(
      v.union(
        v.literal("no-active-model"),
        v.literal("embedding-failed"),
        v.literal("embedding-limit"),
      ),
    ),
    empty: v.boolean(),
    queryTokens: v.number(),
  }),
  v.object({ kind: v.literal("refused-query") }),
  v.object({ kind: v.literal("failed") }),
);

export type SearchOutcome = Infer<typeof searchOutcome>;

export type MetricCounts = {
  searches: number;
  references: number;
  hybrid: number;
  keywordOnly: { noActiveModel: number; embeddingFailed: number; embeddingLimit: number };
  empty: number;
  refusedQueries: number;
  failures: number;
  queryTokens: number;
  latency: number[];
};

export function emptyCounts(): MetricCounts {
  return {
    searches: 0,
    references: 0,
    hybrid: 0,
    keywordOnly: { noActiveModel: 0, embeddingFailed: 0, embeddingLimit: 0 },
    empty: 0,
    refusedQueries: 0,
    failures: 0,
    queryTokens: 0,
    latency: Array<number>(LATENCY_BOUNDS_MS.length + 1).fill(0),
  };
}

const REASON_FIELD = {
  "no-active-model": "noActiveModel",
  "embedding-failed": "embeddingFailed",
  "embedding-limit": "embeddingLimit",
} as const;

/** `counts` with one more search: a new object, `counts` is left as it was. */
export function addSearch(
  counts: MetricCounts,
  outcome: SearchOutcome,
  latencyMs: number,
): MetricCounts {
  const next: MetricCounts = {
    ...counts,
    keywordOnly: { ...counts.keywordOnly },
    latency: [...counts.latency],
    searches: counts.searches + 1,
  };
  next.latency[latencyBucket(latencyMs)]++;
  if (outcome.kind === "reference") next.references++;
  else if (outcome.kind === "refused-query") next.refusedQueries++;
  else if (outcome.kind === "failed") next.failures++;
  else {
    next.queryTokens += outcome.queryTokens;
    if (outcome.empty) next.empty++;
    if (outcome.mode === "hybrid") next.hybrid++;
    else next.keywordOnly[REASON_FIELD[outcome.degradedReason ?? "embedding-failed"]]++;
  }
  return next;
}

/** Just the counts of a stored row. */
export function countsOf(row: MetricCounts): MetricCounts {
  const { searches, references, hybrid, keywordOnly, empty, refusedQueries, failures } = row;
  const { queryTokens, latency } = row;
  return {
    searches,
    references,
    hybrid,
    keywordOnly,
    empty,
    refusedQueries,
    failures,
    queryTokens,
    latency,
  };
}

export function addCounts(a: MetricCounts, b: MetricCounts): MetricCounts {
  return {
    searches: a.searches + b.searches,
    references: a.references + b.references,
    hybrid: a.hybrid + b.hybrid,
    keywordOnly: {
      noActiveModel: a.keywordOnly.noActiveModel + b.keywordOnly.noActiveModel,
      embeddingFailed: a.keywordOnly.embeddingFailed + b.keywordOnly.embeddingFailed,
      embeddingLimit: a.keywordOnly.embeddingLimit + b.keywordOnly.embeddingLimit,
    },
    empty: a.empty + b.empty,
    refusedQueries: a.refusedQueries + b.refusedQueries,
    failures: a.failures + b.failures,
    queryTokens: a.queryTokens + b.queryTokens,
    latency: a.latency.map((count, i) => count + (b.latency[i] ?? 0)),
  };
}

/**
 * The latency bucket's upper bound that `share` of searches fit within, such
 * as 0.95 for p95: at most this many milliseconds. `null` when that share
 * includes searches slower than the last bound (10 seconds), or there were
 * none.
 */
export function latencyAtMost(latency: number[], share: number): number | null {
  const total = latency.reduce((sum, count) => sum + count, 0);
  if (!total) return null;
  let seen = 0;
  for (let i = 0; i < latency.length; i++) {
    seen += latency[i];
    if (seen >= share * total) return LATENCY_BOUNDS_MS[i] ?? null;
  }
  return null;
}
