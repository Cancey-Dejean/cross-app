/**
 * The gates a model must pass before it is marked `ready` (plan section 10,
 * steps 4 to 6; ADR 0013). The target is compared with what search serves
 * now: the active model, or keyword search alone before one is activated.
 *
 * - `coverage`: every passage search reads has a vector made from its present
 *   text.
 * - `errors`: no evaluation query lost its vector channel with the target.
 * - `references`: every reference query still resolves, first.
 * - `recall`, `mrr`, `ndcg`, `duplicates`, `latency`: within `TOLERANCES` of
 *   what search serves now.
 */
import type { EvaluationReport } from "../search/evaluate";
import type { Coverage } from "./coverage";

/**
 * How far the target may fall behind what search serves now. Owner's choice
 * (2026-12-04): a little slack, because 34 draft queries are a small, noisy
 * sample.
 */
export const TOLERANCES = {
  /** Recall@10, MRR and nDCG@10 may each be this much lower. */
  quality: 0.02,
  /** The duplicate rate may be this much higher. */
  duplicateRate: 0.02,
  /** p95 latency may be this many times longer than an active model's. */
  p95Latency: 1.5,
} as const;

export type GateName =
  | "coverage"
  | "errors"
  | "references"
  | "recall"
  | "mrr"
  | "ndcg"
  | "duplicates"
  | "latency";

export type Gate = { gate: GateName; passed: boolean; detail: string };

/** The category of evaluation queries that are only a reference. */
export const REFERENCE_CATEGORY = "reference";

const round = (value: number) => value.toFixed(3);

export function coverageGate(coverage: Coverage): Gate {
  const { passages, current, stale, missing, examples } = coverage;
  if (passages === 0) {
    return { gate: "coverage", passed: false, detail: "There are no passages to search" };
  }
  if (current === passages) {
    return { gate: "coverage", passed: true, detail: `All ${passages} passages are current` };
  }
  return {
    gate: "coverage",
    passed: false,
    detail: `${current} of ${passages} passages are current; ${stale} stale, ${missing} missing (${examples.join(", ")})`,
  };
}

/** No text query fell back to keyword search with the target. */
function errorsGate(target: EvaluationReport): Gate {
  const text = target.queries.filter((query) => query.kind === "results" && query.mode !== "reference");
  const degraded = text.filter((query) => query.mode === "keyword").map((query) => query.id);
  return {
    gate: "errors",
    passed: degraded.length === 0,
    detail: degraded.length
      ? `${degraded.length} of ${text.length} text queries fell back to keyword search: ${degraded.join(", ")}`
      : `None of ${text.length} text queries fell back to keyword search`,
  };
}

/** Every reference query resolves as a reference, with a relevant result first. */
function referencesGate(target: EvaluationReport): Gate {
  const references = target.queries.filter((query) => query.category === REFERENCE_CATEGORY);
  if (!references.length) {
    return { gate: "references", passed: false, detail: "The set has no reference queries" };
  }
  const wrong = references
    .filter((query) => query.mode !== "reference" || query.reciprocalRank !== 1)
    .map((query) => query.id);
  return {
    gate: "references",
    passed: wrong.length === 0,
    detail: wrong.length
      ? `${wrong.length} of ${references.length} reference queries did not resolve first: ${wrong.join(", ")}`
      : `All ${references.length} reference queries resolved first`,
  };
}

/** `value` is at least `baseline - slack`. Unmeasured fails. */
function notBelow(gate: GateName, baseline: number | null, value: number | null): Gate {
  if (baseline === null || value === null) {
    return { gate, passed: false, detail: "Not measured: the set needs judged queries" };
  }
  const floor = baseline - TOLERANCES.quality;
  return {
    gate,
    passed: value >= floor,
    detail: `${round(value)} against ${round(baseline)} now (at least ${round(floor)})`,
  };
}

function duplicatesGate(baseline: number | null, value: number | null): Gate {
  const ceiling = (baseline ?? 0) + TOLERANCES.duplicateRate;
  return {
    gate: "duplicates",
    passed: (value ?? 0) <= ceiling,
    detail: `${round(value ?? 0)} against ${round(baseline ?? 0)} now (at most ${round(ceiling)})`,
  };
}

/**
 * p95 latency against an active model's. Against keyword search alone it is
 * reported, not gated: a query vector adds a request to the provider.
 */
function latencyGate(baseline: EvaluationReport, target: EvaluationReport): Gate {
  const now = baseline.summary.latencyMs.p95;
  const value = target.summary.latencyMs.p95;
  if (now === null || value === null) {
    return { gate: "latency", passed: false, detail: "Not measured: the set has no queries" };
  }
  if (baseline.model === null) {
    return {
      gate: "latency",
      passed: true,
      detail: `p95 ${value} ms against ${now} ms for keyword search alone (not gated: a query vector adds a request)`,
    };
  }
  const ceiling = now * TOLERANCES.p95Latency;
  return {
    gate: "latency",
    passed: value <= ceiling,
    detail: `p95 ${value} ms against ${now} ms now (at most ${Math.round(ceiling)} ms)`,
  };
}

/** The gates that compare the target's run with the run of what search serves now. */
export function qualityGates(baseline: EvaluationReport, target: EvaluationReport): Gate[] {
  const now = baseline.summary;
  const next = target.summary;
  return [
    errorsGate(target),
    referencesGate(target),
    notBelow("recall", now.recallAt10, next.recallAt10),
    notBelow("mrr", now.mrr, next.mrr),
    notBelow("ndcg", now.ndcgAt10, next.ndcgAt10),
    duplicatesGate(now.duplicateRate, next.duplicateRate),
    latencyGate(baseline, target),
  ];
}
