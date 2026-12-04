/**
 * Runs the search evaluation set (`evaluation/search-queries.json`) through
 * the same path as the public search, without its limits, and scores each
 * query (`lib/search/evaluation.ts`). `scripts/evaluate-search.mjs` calls it
 * and saves the report. Internal: it is run by the owner, not by visitors.
 *
 * Latency is the time inside this action for each search, so it leaves out
 * the network and the limit check. Queries run one at a time.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import {
  type Scored,
  scoreQuery,
  type Summary,
  summarize,
  TOP_K,
} from "./lib/search/evaluation";
import { searchFilters } from "./lib/search/filters";
import { RANKING } from "./lib/search/rankFusion";
import { answer, type SearchResponse } from "./search";

export type EvaluatedQuery = Scored & {
  id: string;
  kind: SearchResponse["kind"];
  /** `null` when the query was refused. */
  mode: Extract<SearchResponse, { kind: "results" }>["mode"] | null;
  /** Result labels, best first. */
  top: string[];
};

export type EvaluationReport = {
  rankingVersion: string;
  model: Pick<
    Doc<"embeddingModels">,
    "provider" | "model" | "revision" | "preprocessingVersion"
  > | null;
  /** How many queries ran in each mode. */
  modes: Record<string, number>;
  summary: Summary;
  byCategory: Record<string, Summary>;
  queries: EvaluatedQuery[];
};

export const run = internalAction({
  args: {
    queries: v.array(
      v.object({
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
      }),
    ),
  },
  handler: async (ctx, { queries }): Promise<EvaluationReport> => {
    const model: Doc<"embeddingModels"> | null = await ctx.runQuery(
      internal.embeddingSearch.activeModel,
      {},
    );
    const results: EvaluatedQuery[] = [];
    for (const item of queries) {
      const started = Date.now();
      const response = await answer(ctx, {
        query: item.query,
        filters: item.filters ?? {},
        metered: false,
      });
      const latencyMs = Date.now() - started;
      const labels = response.kind === "results" ? response.results.map((hit) => hit.label) : [];
      const score = scoreQuery(labels, item.judgments);
      const scored: Scored = {
        ...score,
        category: item.category,
        latencyMs,
        returned: labels.length,
      };
      results.push({
        id: item.id,
        kind: response.kind,
        mode: response.kind === "results" ? response.mode : null,
        top: labels.slice(0, TOP_K),
        ...scored,
      });
    }
    const categories = [...new Set(results.map((result) => result.category))];
    return {
      rankingVersion: RANKING.version,
      model: model && {
        provider: model.provider,
        model: model.model,
        revision: model.revision,
        preprocessingVersion: model.preprocessingVersion,
      },
      modes: Object.fromEntries(
        [...new Set(results.map((result) => String(result.mode)))].map((mode) => [
          mode,
          results.filter((result) => String(result.mode) === mode).length,
        ]),
      ),
      summary: summarize(results),
      byCategory: Object.fromEntries(
        categories.map((category) => [
          category,
          summarize(results.filter((result) => result.category === category)),
        ]),
      ),
      queries: results,
    };
  },
});
