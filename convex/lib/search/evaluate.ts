/**
 * Running the evaluation set (`evaluation/search-queries.json`) through the
 * public search's path, without its limits, with one named model or none, and
 * scoring each query (`evaluation.ts`). `searchEvaluation:run` evaluates the
 * active model; `embeddingMigration:validate` evaluates a target beside it.
 *
 * Latency is the time inside the action for each search, so it leaves out the
 * network and the limit check.
 */
import { type Infer, v } from "convex/values";

import type { Doc } from "../../_generated/dataModel";
import type { ActionCtx } from "../../_generated/server";
import { answerWithUsage, type SearchResponse } from "../../search";
import { type Scored, scoreQuery, type Summary, summarize, TOP_K } from "./evaluation";
import { searchFilters } from "./filters";
import { RANKING } from "./rankFusion";

export const evaluationQuery = v.object({
  id: v.string(),
  category: v.string(),
  query: v.string(),
  filters: v.optional(searchFilters),
  judgments: v.array(
    v.object({
      reference: v.string(),
      grade: v.union(v.literal(1), v.literal(2), v.literal(3)),
    }),
  ),
});
export type EvaluationQuery = Infer<typeof evaluationQuery>;

/** The query set's own record of itself, kept with every report. */
export const evaluationDataset = v.object({
  version: v.string(),
  status: v.string(),
  reviewedBy: v.union(v.string(), v.null()),
  reviewedOn: v.union(v.string(), v.null()),
});
export type EvaluationDataset = Infer<typeof evaluationDataset>;

export type EvaluatedQuery = Scored & {
  id: string;
  kind: SearchResponse["kind"];
  /** `null` when the query was refused. */
  mode: Extract<SearchResponse, { kind: "results" }>["mode"] | null;
  /** Result labels, best first. */
  top: string[];
  /** Tokens billed for the query vector; 0 without one. */
  queryTokens: number;
};

export type EvaluationReport = {
  rankingVersion: string;
  /** The model searched with, or `null` for keyword search alone. */
  model: Pick<
    Doc<"embeddingModels">,
    "provider" | "model" | "revision" | "preprocessingVersion"
  > | null;
  /** How many queries ran in each mode. */
  modes: Record<string, number>;
  summary: Summary;
  byCategory: Record<string, Summary>;
  /** Tokens billed for query vectors over the whole run. */
  queryTokens: number;
  queries: EvaluatedQuery[];
};

/** Runs and scores one query, searching with `model`, or keyword alone. */
export async function evaluateQuery(
  ctx: ActionCtx,
  item: EvaluationQuery,
  model: Doc<"embeddingModels"> | null,
): Promise<EvaluatedQuery> {
  const started = Date.now();
  const { response, queryTokens } = await answerWithUsage(ctx, {
    query: item.query,
    filters: item.filters ?? {},
    metered: false,
    model,
  });
  const latencyMs = Date.now() - started;
  const labels = response.kind === "results" ? response.results.map((hit) => hit.label) : [];
  return {
    id: item.id,
    kind: response.kind,
    mode: response.kind === "results" ? response.mode : null,
    top: labels.slice(0, TOP_K),
    queryTokens,
    ...scoreQuery(labels, item.judgments),
    category: item.category,
    latencyMs,
    returned: labels.length,
  };
}

/** The report for one model's run, overall and by category. */
export function evaluationReport(
  results: EvaluatedQuery[],
  model: Doc<"embeddingModels"> | null,
): EvaluationReport {
  const count = (values: string[]) =>
    Object.fromEntries(
      [...new Set(values)].map((value) => [value, values.filter((v) => v === value).length]),
    );
  const categories = [...new Set(results.map((result) => result.category))];
  return {
    rankingVersion: RANKING.version,
    model: model && {
      provider: model.provider,
      model: model.model,
      revision: model.revision,
      preprocessingVersion: model.preprocessingVersion,
    },
    modes: count(results.map((result) => String(result.mode))),
    summary: summarize(results),
    byCategory: Object.fromEntries(
      categories.map((category) => [
        category,
        summarize(results.filter((result) => result.category === category)),
      ]),
    ),
    queryTokens: results.reduce((sum, result) => sum + result.queryTokens, 0),
    queries: results,
  };
}
