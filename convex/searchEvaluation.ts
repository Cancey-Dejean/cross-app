/**
 * Runs the search evaluation set through the same path as the public search,
 * without its limits, on the active model (`lib/search/evaluate.ts`).
 * `scripts/evaluate-search.mjs` calls it and saves the report. Internal: it is
 * run by the owner, not by visitors. Queries run one at a time.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import {
  type EvaluatedQuery,
  evaluateQuery,
  evaluationQuery,
  type EvaluationReport,
  evaluationReport,
} from "./lib/search/evaluate";

export const run = internalAction({
  args: { queries: v.array(evaluationQuery) },
  handler: async (ctx, { queries }): Promise<EvaluationReport> => {
    // Read once: the whole run stays on this model.
    const model: Doc<"embeddingModels"> | null = await ctx.runQuery(
      internal.embeddingSearch.activeModel,
      {},
    );
    const results: EvaluatedQuery[] = [];
    for (const item of queries) results.push(await evaluateQuery(ctx, item, model));
    return evaluationReport(results, model);
  },
});
