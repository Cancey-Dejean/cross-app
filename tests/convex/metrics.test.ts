import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import {
  addSearch,
  DAY_MS,
  emptyCounts,
  HOUR_MS,
  KEEP_METRICS_DAYS,
  LATENCY_BOUNDS_MS,
  latencyAtMost,
  latencyBucket,
  METRIC_SHARDS,
} from "../../convex/lib/search/metrics";
import { rows } from "./seed";
import { testBackend } from "./setup";

describe("latency", () => {
  test.each([
    [0, 0],
    [100, 0],
    [101, 1],
    [1_000, 3],
    [10_000, 6],
    [10_001, 7],
  ])("%i ms is in bucket %i", (ms, bucket) => {
    expect(latencyBucket(ms)).toBe(bucket);
  });

  test("percentiles are the bucket's upper bound", () => {
    const latency = [50, 30, 10, 5, 3, 1, 1, 0];
    expect(latencyAtMost(latency, 0.5)).toBe(100);
    expect(latencyAtMost(latency, 0.95)).toBe(1_000);
    expect(latencyAtMost([0, 0, 0, 0, 0, 0, 0, 1], 0.5)).toBeNull();
    expect(latencyAtMost(emptyCounts().latency, 0.5)).toBeNull();
    expect(emptyCounts().latency).toHaveLength(LATENCY_BOUNDS_MS.length + 1);
  });

  test("adding a search leaves the counts it was given as they were", () => {
    const before = emptyCounts();
    const after = addSearch(before, { kind: "reference" }, 50);
    expect(before).toEqual(emptyCounts());
    expect(after).toMatchObject({ searches: 1, references: 1 });
    expect(after.latency[0]).toBe(1);
  });
});

describe("stored counts", () => {
  const NOW = Date.UTC(2026, 11, 5, 13, 30);

  async function record(t: ReturnType<typeof testBackend>, at: number, latencyMs = 200) {
    await t.mutation(internal.searchMetrics.record, {
      outcome: { kind: "ranked", mode: "hybrid", empty: false, queryTokens: 5 },
      latencyMs,
      at,
    });
  }

  test("one row per hour and shard, at most", async () => {
    const t = testBackend();
    for (let i = 0; i < 50; i++) await record(t, NOW + i * 1000);
    const stored = await rows(t, "searchMetrics");
    expect(stored.length).toBeLessThanOrEqual(METRIC_SHARDS);
    expect(new Set(stored.map((row) => row.hour))).toEqual(
      new Set([Date.UTC(2026, 11, 5, 13)]),
    );
    expect(stored.reduce((sum, row) => sum + row.searches, 0)).toBe(50);
  });

  test("the summary adds them up by UTC day", async () => {
    const t = testBackend();
    await record(t, NOW, 80);
    await record(t, NOW - HOUR_MS, 80);
    await record(t, NOW - DAY_MS, 3_000);
    await record(t, NOW - 3 * DAY_MS, 80);
    const summary = await t.query(internal.searchMetrics.summary, { days: 1, now: NOW });
    expect(summary.from).toBe("2026-12-04T00:00:00.000Z");
    expect(summary.days.map((day) => [day.day, day.searches])).toEqual([
      ["2026-12-04", 1],
      ["2026-12-05", 2],
    ]);
    expect(summary.total).toMatchObject({
      searches: 3,
      hybrid: 3,
      queryTokens: 15,
      p50AtMostMs: 100,
      p95AtMostMs: 5_000,
    });
  });

  test.each([0, 32, 1.5])("the summary refuses %s days", async (days) => {
    const t = testBackend();
    await expect(t.query(internal.searchMetrics.summary, { days })).rejects.toThrow(
      "Ask for 1 to 31 days",
    );
  });

  test(`counts older than ${KEEP_METRICS_DAYS} days are deleted`, async () => {
    const t = testBackend();
    await record(t, NOW - KEEP_METRICS_DAYS * DAY_MS - HOUR_MS);
    await record(t, NOW - KEEP_METRICS_DAYS * DAY_MS + HOUR_MS);
    expect(await t.mutation(internal.searchMetrics.clearOld, { now: NOW })).toBe(1);
    const left = await rows(t, "searchMetrics");
    expect(left).toHaveLength(1);
    expect(left[0].hour).toBeGreaterThan(NOW - KEEP_METRICS_DAYS * DAY_MS);
  });
});
