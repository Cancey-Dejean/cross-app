/**
 * Retrieval (plan section 8, steps 3 and 4): keyword and vector candidates for
 * one query, found concurrently and filtered inside each index. Ranking them
 * together is the next step's job. Nothing here logs the query.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { type ActionCtx, internalAction, internalQuery } from "./_generated/server";
import { createProvider } from "./lib/embeddings/factory";
import { queryText } from "./lib/embeddings/preprocess";
import { MAX_RESULTS, nearestPassages, type VectorHit } from "./lib/embeddings/registry";
import { keywordText, SEARCH_TRANSLATION } from "./lib/search/corpus";
import {
  scopeOf,
  type SearchScope,
  searchFilters,
  searchScope,
} from "./lib/search/filters";
import { checkQuery } from "./lib/search/query";
import { requireRecordedApproval } from "./lib/translations";

/** Candidates per channel. Plan section 8 suggests starting with 30 to 50. */
export const CANDIDATES_PER_CHANNEL = 40;

export type VectorChannel =
  | {
      status: "ok";
      modelConfigId: Id<"embeddingModels">;
      /** Tokens billed for the query vector. */
      tokens: number;
      hits: VectorHit[];
    }
  /** Search can still go on with keyword candidates only. */
  | { status: "unavailable"; reason: "no-active-model" | "embedding-failed" };

export type Candidates = {
  /** Passages, best match first. */
  keyword: Id<"passages">[];
  vector: VectorChannel;
};

/** Full-text candidates from the search translation's passages, best first. */
export const keyword = internalQuery({
  args: { text: v.string(), scope: searchScope, limit: v.number() },
  handler: async (ctx, { text, scope, limit }) => {
    const { translation } = await requireRecordedApproval(ctx, SEARCH_TRANSLATION);
    const rows = await ctx.db
      .query("passages")
      .withSearchIndex("search_text", (q) => {
        const query = q
          .search("searchText", keywordText(text))
          .eq("translationId", translation._id);
        if (scope.bookKey !== undefined) return query.eq("bookKey", scope.bookKey);
        if (scope.testament !== undefined) return query.eq("testament", scope.testament);
        return query;
      })
      .take(limit);
    return rows.map((row) => row._id);
  },
});

async function vectorCandidates(
  ctx: ActionCtx,
  model: Doc<"embeddingModels"> | null,
  text: string,
  scope: SearchScope | null,
  limit: number,
): Promise<VectorChannel> {
  if (!model) return { status: "unavailable", reason: "no-active-model" };
  if (!scope) return { status: "ok", modelConfigId: model._id, tokens: 0, hits: [] };
  let embedded: { vector: number[]; tokens: number };
  try {
    embedded = await createProvider(model).embedQuery(queryText(model, text));
  } catch (error) {
    // The reason only: never the query.
    const reason = error instanceof Error ? error.message : "unknown error";
    console.warn(`Query embedding failed: ${reason}`);
    return { status: "unavailable", reason: "embedding-failed" };
  }
  const hits = await nearestPassages(ctx, model, embedded.vector, limit, scope);
  return { status: "ok", modelConfigId: model._id, tokens: embedded.tokens, hits };
}

/**
 * Keyword and vector candidates for a text query. Callers check the query and
 * try it as a reference first; this refuses a query `checkQuery` refuses.
 */
export const candidates = internalAction({
  args: {
    query: v.string(),
    filters: searchFilters,
    limit: v.optional(v.number()),
  },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, args): Promise<Candidates> => {
    const check = checkQuery(args.query);
    if (!check.ok) throw new Error(check.message);
    const limit = args.limit ?? CANDIDATES_PER_CHANNEL;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
      throw new Error(`Ask for 1 to ${MAX_RESULTS} candidates, not ${limit}`);
    }
    const scope = scopeOf(args.filters);
    // Read once: the whole request stays on this model.
    const model: Doc<"embeddingModels"> | null = await ctx.runQuery(
      internal.embeddingSearch.activeModel,
      {},
    );
    const [keyword, vector] = await Promise.all([
      scope
        ? ctx.runQuery(internal.search.keyword, { text: check.text, scope, limit })
        : Promise.resolve([]),
      vectorCandidates(ctx, model, check.text, scope, limit),
    ]);
    return { keyword, vector };
  },
});
