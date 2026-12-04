// Search evaluation: the metrics, the committed query set, and the action
// that runs it, on the committed fixtures. No model is active, so nothing is
// sent to OpenAI.
import { describe, expect, test } from "vitest";

import dataset from "../../evaluation/search-queries.json";
import { internal } from "../../convex/_generated/api";
import {
  type Judgment,
  overlaps,
  percentile,
  type Scored,
  scoreQuery,
  spanOf,
  summarize,
} from "../../convex/lib/search/evaluation";
import { fixture } from "./fixtures";
import { testBackend } from "./setup";

describe("spans", () => {
  test("read references and result labels as verse spans", () => {
    expect(spanOf("Matthew 18:21-35")).toEqual({ bookKey: "MAT", from: 18021, to: 18035 });
    expect(spanOf("Mark 7:18–23")).toEqual({ bookKey: "MRK", from: 7018, to: 7023 });
    expect(spanOf("1 Samuel 17")).toEqual({ bookKey: "1SA", from: 17001, to: 17999 });
    expect(spanOf("Jude 1:3")).toEqual({ bookKey: "JUD", from: 1003, to: 1003 });
    expect(spanOf("John 3:16–4:2")).toEqual({ bookKey: "JHN", from: 3016, to: 4002 });
    expect(spanOf("eating pork")).toBeNull();
  });

  test("overlap needs the same book and a shared verse", () => {
    const span = (reference: string) => spanOf(reference)!;
    expect(overlaps(span("Mark 7:14-23"), span("Mark 7:19"))).toBe(true);
    expect(overlaps(span("Mark 7:14-23"), span("Mark 7:24"))).toBe(false);
    expect(overlaps(span("Mark 7:14"), span("Matthew 7:14"))).toBe(false);
  });
});

describe("scoring one query", () => {
  const judgments: Judgment[] = [
    { reference: "Leviticus 11:7-8", grade: 3 },
    { reference: "Mark 7:14-23", grade: 2 },
    { reference: "Isaiah 65:4", grade: 1 },
  ];

  test("a perfect ranking scores 1", () => {
    expect(scoreQuery(["Leviticus 11:7", "Mark 7:18–23", "Isaiah 65:4"], judgments)).toEqual({
      recall: 1,
      reciprocalRank: 1,
      ndcg: 1,
      duplicateRate: 0,
    });
  });

  test("MRR counts the first relevant result; grade 1 is not relevant", () => {
    const score = scoreQuery(["Psalm 3:1", "Isaiah 65:4", "Mark 7:19"], judgments);
    expect(score.reciprocalRank).toBeCloseTo(1 / 3);
    expect(score.recall).toBe(0.5);
  });

  test("nDCG discounts by rank, with 2^grade - 1 gains", () => {
    const score = scoreQuery(["Mark 7:19", "Leviticus 11:7"], judgments.slice(0, 2));
    const ideal = 7 + 3 / Math.log2(3);
    expect(score.ndcg).toBeCloseTo((3 + 7 / Math.log2(3)) / ideal);
  });

  test("a judgment is credited once, and repeats count as duplicates", () => {
    const score = scoreQuery(["Mark 7:14–18", "Mark 7:19", "Mark 7:18–20"], judgments);
    // The third result shares Mark 7:18 with the first.
    expect(score.duplicateRate).toBeCloseTo(1 / 3);
    const once = scoreQuery(["Mark 7:14–18"], judgments);
    expect(score.ndcg).toBeCloseTo(once.ndcg!);
  });

  test("only the top ten count", () => {
    const misses = Array.from({ length: 10 }, (_, i) => `Psalm 3:${i + 1}`);
    expect(scoreQuery([...misses, "Leviticus 11:7"], judgments)).toMatchObject({
      recall: 0,
      reciprocalRank: 0,
      ndcg: 0,
    });
  });

  test("a query with no judgments has no relevance scores", () => {
    expect(scoreQuery(["Psalm 3:1"], [])).toEqual({
      recall: null,
      reciprocalRank: null,
      ndcg: null,
      duplicateRate: 0,
    });
  });

  test("refuses a judgment that is not a reference", () => {
    expect(() => scoreQuery([], [{ reference: "pigs", grade: 3 }])).toThrow("Not a reference");
  });
});

describe("summaries", () => {
  test("nearest-rank percentiles", () => {
    const values = Array.from({ length: 20 }, (_, i) => 20 - i);
    expect(percentile(values, 50)).toBe(10);
    expect(percentile(values, 95)).toBe(19);
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([], 50)).toBeNull();
  });

  test("means skip queries without judgments; latency covers all", () => {
    const base = { category: "x", duplicateRate: 0 };
    const scored: Scored[] = [
      { ...base, recall: 1, reciprocalRank: 1, ndcg: 1, latencyMs: 10, returned: 3 },
      { ...base, recall: 0, reciprocalRank: 0, ndcg: 0, latencyMs: 30, returned: 0 },
      { ...base, recall: null, reciprocalRank: null, ndcg: null, latencyMs: 20, returned: 4 },
    ];
    expect(summarize(scored)).toEqual({
      queries: 3,
      recallAt10: 0.5,
      mrr: 0.5,
      ndcgAt10: 0.5,
      duplicateRate: 0,
      latencyMs: { p50: 20, p95: 30 },
      noJudgmentsWithResults: 1,
    });
  });
});

describe("the query set", () => {
  const { queries } = dataset;

  test("ids are unique and every judgment is a graded reference", () => {
    expect(new Set(queries.map((query) => query.id)).size).toBe(queries.length);
    for (const query of queries) {
      for (const judgment of query.judgments) {
        expect(spanOf(judgment.reference), `${query.id}: ${judgment.reference}`).not.toBeNull();
        expect([1, 2, 3]).toContain(judgment.grade);
      }
    }
  });

  test("no query judges the same verses twice", () => {
    for (const query of queries) {
      const spans = query.judgments.map((judgment) => spanOf(judgment.reference)!);
      spans.forEach((span, i) =>
        spans.slice(i + 1).forEach((other) => expect(overlaps(span, other), query.id).toBe(false)),
      );
    }
  });

  test("covers the cases plan section 12 asks for, with the seeds", () => {
    const categories = new Set(queries.map((query) => query.category));
    for (const category of ["reference", "keyword", "question", "topic", "ambiguous", "no-result"]) {
      expect(categories).toContain(category);
    }
    const byQuery = new Map(queries.map((query) => [query.query, query]));
    for (const seed of [
      "What does the Bible say about eating pork?",
      "What does the Bible say about forgiving others?",
      "What does the Bible say about anxiety?",
      "What does the Bible say about loving enemies?",
      "John 3:16",
      "swine",
    ]) {
      expect(byQuery.has(seed), seed).toBe(true);
    }
    // Queries meant to find nothing have no judgments; every other one has some.
    for (const query of queries) {
      expect(query.judgments.length === 0, query.id).toBe(query.category === "no-result");
    }
  });

  test("is marked as a draft until a person reviews it", () => {
    expect(dataset.status === "reviewed").toBe(dataset.reviewedBy !== null);
  });
});

describe("the evaluation run", () => {
  test("scores each query on the same path as the public search", async () => {
    const t = testBackend();
    await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
    for (const name of ["MRK-7", "ACT-10", "PSA-3"]) {
      await t.mutation(internal.ingestion.chapter, fixture("BSB", name));
    }
    const report = await t.action(internal.searchEvaluation.run, {
      queries: [
        {
          id: "reference",
          category: "reference",
          query: "Mk 7:6-7",
          judgments: [{ reference: "Mark 7:6-7", grade: 3 }],
        },
        {
          id: "keyword",
          category: "keyword",
          query: "unclean",
          filters: { testament: "new" },
          judgments: [{ reference: "Acts 10:14", grade: 3 }],
        },
        { id: "nothing", category: "no-result", query: "zebra", judgments: [] },
      ],
    });
    expect(report).toMatchObject({ rankingVersion: "1", model: null });
    expect(report.modes).toEqual({ reference: 1, keyword: 2 });
    const [reference, keyword, nothing] = report.queries;
    expect(reference).toMatchObject({
      kind: "results",
      mode: "reference",
      top: ["Mark 7:6–7"],
      recall: 1,
      reciprocalRank: 1,
      ndcg: 1,
    });
    expect(keyword.returned).toBeGreaterThan(0);
    expect(keyword.top.length).toBeLessThanOrEqual(10);
    expect(keyword.top.every((label) => /^(Mark|Acts) /.test(label))).toBe(true);
    expect(nothing).toMatchObject({ returned: 0, recall: null, duplicateRate: 0 });
    expect(report.summary.queries).toBe(3);
    expect(report.summary.latencyMs.p95).toBeGreaterThanOrEqual(0);
    expect(Object.keys(report.byCategory).sort()).toEqual(["keyword", "no-result", "reference"]);
  });
});
