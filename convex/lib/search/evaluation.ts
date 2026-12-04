/**
 * Search evaluation (plan section 12): how well ranked results match a
 * reviewed set of queries. Results and judgments are compared as verse spans
 * read from their references, so a judgment such as `Matthew 18:21–35` is met
 * by any result that shares a verse with it.
 *
 * - A judgment is relevant at grade 2 or 3. Grade 1 is useful context: it
 *   counts toward nDCG, not recall or MRR.
 * - Each judgment is credited once, to the first result that meets it. A
 *   later result that meets only judgments already credited gains nothing:
 *   ten slices of one passage are not ten answers.
 * - A duplicate is a result that shares a verse with a better-ranked one.
 */
import { parseReference } from "./reference";

/** Results scored per query. */
export const TOP_K = 10;
export const RELEVANT_GRADE = 2;

export type Grade = 1 | 2 | 3;
export type Judgment = { reference: string; grade: Grade };

/** Verses of one book, as `chapter * 1000 + verse`, both ends included. */
export type Span = { bookKey: string; from: number; to: number };

/** The verses a reference names. A whole chapter runs to its last verse. */
export function spanOf(reference: string): Span | null {
  const parsed = parseReference(reference);
  if (parsed?.kind !== "reference") return null;
  const { bookKey, start, end } = parsed.reference;
  return {
    bookKey,
    from: start.chapter * 1000 + (start.verse ?? 1),
    to: end.chapter * 1000 + (end.verse ?? 999),
  };
}

export function overlaps(a: Span, b: Span) {
  return a.bookKey === b.bookKey && a.from <= b.to && b.from <= a.to;
}

export type QueryScore = {
  /** `null` for a query with no judgments, such as one meant to find nothing. */
  recall: number | null;
  /** 1 / rank of the first relevant result; 0 if none in the top K. */
  reciprocalRank: number | null;
  ndcg: number | null;
  /** Share of the top K that repeat a verse of a better-ranked result. */
  duplicateRate: number;
};

const gain = (grade: number) => 2 ** grade - 1;
const discount = (index: number) => Math.log2(index + 2);

/** Scores one query's result labels, best first, against its judgments. */
export function scoreQuery(labels: string[], judgments: Judgment[], k = TOP_K): QueryScore {
  const top = labels.slice(0, k).map(spanOf);
  const judged = judgments.map((judgment) => {
    const span = spanOf(judgment.reference);
    if (!span) throw new Error(`Not a reference: ${judgment.reference}`);
    return { ...judgment, span };
  });

  const credited = new Set<number>();
  let dcg = 0;
  let duplicates = 0;
  let firstRelevant: number | null = null;
  top.forEach((span, index) => {
    if (!span) return;
    if (top.slice(0, index).some((earlier) => earlier && overlaps(earlier, span))) duplicates++;
    const met = judged.flatMap((judgment, at) => (overlaps(judgment.span, span) ? [at] : []));
    if (firstRelevant === null && met.some((at) => judged[at].grade >= RELEVANT_GRADE)) {
      firstRelevant = index + 1;
    }
    const fresh = met.filter((at) => !credited.has(at));
    if (!fresh.length) return;
    fresh.forEach((at) => credited.add(at));
    dcg += gain(Math.max(...fresh.map((at) => judged[at].grade))) / discount(index);
  });

  const duplicateRate = top.length ? duplicates / top.length : 0;
  if (!judged.length) {
    return { recall: null, reciprocalRank: null, ndcg: null, duplicateRate };
  }
  const relevant = judged.filter((judgment) => judgment.grade >= RELEVANT_GRADE);
  const found = relevant.filter((judgment) =>
    top.some((span) => span && overlaps(span, judgment.span)),
  );
  const ideal = judged
    .map((judgment) => judgment.grade)
    .sort((a, b) => b - a)
    .slice(0, k)
    .reduce((sum, grade, index) => sum + gain(grade) / discount(index), 0);
  return {
    recall: relevant.length ? found.length / relevant.length : null,
    reciprocalRank: relevant.length ? (firstRelevant ? 1 / firstRelevant : 0) : null,
    ndcg: dcg / ideal,
    duplicateRate,
  };
}

/** Nearest-rank percentile: the smallest value with `p`% at or below it. */
export function percentile(values: number[], p: number) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

function mean(values: (number | null)[]) {
  const known = values.filter((value) => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}

export type Scored = QueryScore & { category: string; latencyMs: number; returned: number };

export type Summary = {
  queries: number;
  recallAt10: number | null;
  mrr: number | null;
  ndcgAt10: number | null;
  duplicateRate: number | null;
  latencyMs: { p50: number | null; p95: number | null };
  /** Queries with no judgments that still returned results. */
  noJudgmentsWithResults: number;
};

/** Means over the queries that have judgments; latency over all of them. */
export function summarize(scored: Scored[]): Summary {
  const latencies = scored.map((query) => query.latencyMs);
  return {
    queries: scored.length,
    recallAt10: mean(scored.map((query) => query.recall)),
    mrr: mean(scored.map((query) => query.reciprocalRank)),
    ndcgAt10: mean(scored.map((query) => query.ndcg)),
    duplicateRate: mean(
      scored.filter((query) => query.returned > 0).map((query) => query.duplicateRate),
    ),
    latencyMs: { p50: percentile(latencies, 50), p95: percentile(latencies, 95) },
    noJudgmentsWithResults: scored.filter((query) => query.ndcg === null && query.returned > 0)
      .length,
  };
}
