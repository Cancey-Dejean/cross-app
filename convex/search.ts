/**
 * Text search (plan section 8, steps 3 to 6 and 10): keyword and vector
 * candidates found concurrently and filtered inside each index, then ranked
 * together, deduplicated and bounded. When vectors are unavailable, search
 * goes on with keyword candidates and says so. Nothing here logs the query.
 */
import { v } from "convex/values";

import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  type ActionCtx,
  internalAction,
  internalQuery,
  query,
} from "./_generated/server";
import { createProvider } from "./lib/embeddings/factory";
import { queryText } from "./lib/embeddings/preprocess";
import { MAX_RESULTS, nearestPassages, type VectorHit } from "./lib/embeddings/registry";
import { keywordText, SEARCH_TRANSLATION } from "./lib/search/corpus";
import { deduplicate } from "./lib/search/deduplicate";
import {
  type SearchFilters,
  scopeOf,
  type SearchScope,
  searchFilters,
  searchScope,
} from "./lib/search/filters";
import type { CrossReferenceCredit } from "./lib/related";
import { passageHit, referenceHit, type SearchHit } from "./lib/search/hits";
import { checkGateway } from "./lib/search/gateway";
import type { SearchOutcome } from "./lib/search/metrics";
import { checkQuery } from "./lib/search/query";
import { type Fused, fuse, RANKING } from "./lib/search/rankFusion";
import { parseReference } from "./lib/search/reference";
import { resolveReference } from "./lib/search/resolve";
import type { LinkedPassages } from "./related";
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
  | {
      status: "unavailable";
      /** `embedding-limit`: the shared budget for query embeddings is spent. */
      reason: "no-active-model" | "embedding-failed" | "embedding-limit";
    };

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
  metered: boolean,
): Promise<VectorChannel> {
  if (!model) return { status: "unavailable", reason: "no-active-model" };
  if (!scope) return { status: "ok", modelConfigId: model._id, tokens: 0, hits: [] };
  if (metered && !(await ctx.runMutation(internal.searchLimits.admitQueryEmbedding, {}))) {
    return { status: "unavailable", reason: "embedding-limit" };
  }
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

const textQueryArgs = {
  query: v.string(),
  filters: searchFilters,
  limit: v.optional(v.number()),
};

type TextQuery = {
  query: string;
  filters: SearchFilters;
  limit?: number;
  /** Count query embeddings against the shared limit: the public search does. */
  metered?: boolean;
  /**
   * Evaluation only: the model to search with in place of the active one, or
   * `null` for keyword search alone. The public search never sets it.
   */
  model?: Doc<"embeddingModels"> | null;
};

/**
 * Keyword and vector candidates for a text query. Callers check the query and
 * try it as a reference first; this refuses a query `checkQuery` refuses.
 */
async function findCandidates(ctx: ActionCtx, args: TextQuery): Promise<Candidates> {
  const check = checkQuery(args.query);
  if (!check.ok) throw new Error(check.message);
  const limit = args.limit ?? CANDIDATES_PER_CHANNEL;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
    throw new Error(`Ask for 1 to ${MAX_RESULTS} candidates, not ${limit}`);
  }
  const scope = scopeOf(args.filters);
  // Read once: the whole request stays on this model.
  const model: Doc<"embeddingModels"> | null =
    args.model !== undefined
      ? args.model
      : await ctx.runQuery(internal.embeddingSearch.activeModel, {});
  const [keyword, vector] = await Promise.all([
    scope
      ? ctx.runQuery(internal.search.keyword, { text: check.text, scope, limit })
      : Promise.resolve([]),
    vectorCandidates(ctx, model, check.text, scope, limit, args.metered ?? false),
  ]);
  return { keyword, vector };
}

/** Each channel's candidates, unranked: for evaluation and checks. */
export const candidates = internalAction({
  args: textQueryArgs,
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: (ctx, args): Promise<Candidates> => findCandidates(ctx, args),
});

/** The most results one query returns, after deduplication. */
export const MAX_RANKED = 30;

export type RankedResult = Pick<
  Doc<"passages">,
  "key" | "kind" | "startVerseKey" | "endVerseKey"
> & {
  passageId: Id<"passages">;
  /** Which channels found it. Not a measure of certainty. */
  matchType: "hybrid" | "keyword" | "semantic";
  /** The fused score, for evaluation only: never shown. */
  score: number;
  ranks: Fused<Id<"passages">>["ranks"];
  /** Keys of lower-ranked passages left out because they overlap this one. */
  absorbed: string[];
};

export type RankedSearch = {
  /** `keyword` when vectors were unavailable: degraded, and said so. */
  mode: "hybrid" | "keyword";
  degradedReason?: Extract<VectorChannel, { status: "unavailable" }>["reason"];
  rankingVersion: string;
  /** Tokens billed for the query vector, for cost; 0 without one. */
  queryTokens: number;
  results: RankedResult[];
};

type PassageSummary = Pick<
  RankedResult,
  "passageId" | "key" | "kind" | "startVerseKey" | "endVerseKey"
> & { verseIds: Id<"verses">[] };

/** The passages behind ranked ids, in the same order. Missing ones are dropped. */
export const passageSummaries = internalQuery({
  args: { ids: v.array(v.id("passages")) },
  handler: async (ctx, { ids }): Promise<PassageSummary[]> => {
    const rows = await Promise.all(ids.map((id) => ctx.db.get(id)));
    return rows.flatMap((row) =>
      row
        ? [
            {
              passageId: row._id,
              key: row.key,
              kind: row.kind,
              startVerseKey: row.startVerseKey,
              endVerseKey: row.endVerseKey,
              verseIds: row.verseIds,
            },
          ]
        : [],
    );
  },
});

function matchType(ranks: RankedResult["ranks"]): RankedResult["matchType"] {
  if (ranks.keyword !== undefined && ranks.vector !== undefined) return "hybrid";
  return ranks.keyword !== undefined ? "keyword" : "semantic";
}

/**
 * A text query's results: both channels ranked together by reciprocal rank
 * fusion, overlapping passages folded into the better-ranked one, at most
 * `MAX_RANKED`. All results come back at once, and the page shows them a few
 * at a time, so paging needs no stored copy of the query.
 */
async function rankText(ctx: ActionCtx, args: TextQuery): Promise<RankedSearch> {
  const { keyword, vector } = await findCandidates(ctx, args);
  const fused = fuse({
    keyword,
    vector: vector.status === "ok" ? vector.hits.map((hit) => hit.passageId) : [],
  });
  const summaries: PassageSummary[] = await ctx.runQuery(
    internal.search.passageSummaries,
    { ids: fused.map((entry) => entry.id) },
  );
  const byId = new Map(fused.map((entry) => [entry.id, entry]));
  const results = deduplicate(summaries)
    .slice(0, MAX_RANKED)
    .map((item): RankedResult => {
      const { score, ranks } = byId.get(item.passageId)!;
      return {
        passageId: item.passageId,
        key: item.key,
        kind: item.kind,
        startVerseKey: item.startVerseKey,
        endVerseKey: item.endVerseKey,
        matchType: matchType(ranks),
        score,
        ranks,
        absorbed: item.absorbed.map((other) => other.key),
      };
    });
  return {
    mode: vector.status === "ok" ? "hybrid" : "keyword",
    ...(vector.status === "unavailable" && { degradedReason: vector.reason }),
    rankingVersion: RANKING.version,
    queryTokens: vector.status === "ok" ? vector.tokens : 0,
    results,
  };
}

export const ranked = internalAction({
  args: textQueryArgs,
  handler: (ctx, args): Promise<RankedSearch> => rankText(ctx, args),
});

export type SearchResponse =
  | { kind: "invalid-query"; message: string }
  /** `label` is `null` when the numbers themselves are wrong, as in `John 0`. */
  | { kind: "reference-not-found"; label: string | null; message: string }
  | {
      kind: "results";
      /** `keyword` means vectors were unavailable: say so on the page. */
      mode: "hybrid" | "keyword" | "reference";
      results: SearchHit[];
      /**
       * Published cross-references of the first results, labeled apart from
       * them (`related:linked`). None for a reference.
       */
      linked: SearchHit[];
      /** The credit for `linked`; `null` when it is empty. */
      linkedCredit: CrossReferenceCredit | null;
    };

/**
 * A query that is only a reference, as one result, or why it was not found.
 * `null` when the query is not a reference. The landing page uses it for its
 * sample passage.
 */
export const reference = query({
  args: { query: v.string() },
  handler: async (ctx, args): Promise<SearchResponse | null> => {
    const check = checkQuery(args.query);
    if (!check.ok) return { kind: "invalid-query", message: check.message };
    const parsed = parseReference(check.text);
    if (!parsed) return null;
    if (parsed.kind === "invalid") {
      return { kind: "reference-not-found", label: null, message: parsed.message };
    }
    const resolved = await resolveReference(ctx, parsed.reference);
    if (!resolved.ok) {
      return { kind: "reference-not-found", label: resolved.label, message: resolved.message };
    }
    const hit = await referenceHit(ctx, resolved);
    if (!hit) {
      const message = `No translation here has ${resolved.label}`;
      return { kind: "reference-not-found", label: resolved.label, message };
    }
    return { kind: "results", mode: "reference", results: [hit], linked: [], linkedCredit: null };
  },
});

/** Ranked passages as results, in order. */
export const hits = internalQuery({
  args: {
    items: v.array(
      v.object({
        passageId: v.id("passages"),
        matchType: v.union(v.literal("hybrid"), v.literal("keyword"), v.literal("semantic")),
      }),
    ),
  },
  handler: async (ctx, { items }): Promise<SearchHit[]> => {
    const found = await Promise.all(
      items.map((item) => passageHit(ctx, item.passageId, item.matchType)),
    );
    return found.filter((hit) => hit !== null);
  },
});

/**
 * Search: a reference is looked up directly and ignores filters; anything else
 * is ranked text search. Only the web app's server may call it, with the
 * gateway secret (`lib/search/gateway.ts`); browsers ask `/api/search`. Each
 * call is counted against the visitor's limit, the address's and the shared
 * one first, and throws `rate-limited` past any. `visitor` is the random id
 * the browser keeps for the tab (`src/lib/visitor.ts`); `address` is a keyed
 * hash of the caller's IP address, when the server knows it.
 */
export const search = action({
  args: {
    query: v.string(),
    filters: searchFilters,
    visitor: v.string(),
    address: v.optional(v.string()),
    gateway: v.string(),
  },
  handler: async (ctx, { query, filters, visitor, address, gateway }): Promise<SearchResponse> => {
    checkGateway(gateway);
    await ctx.runMutation(internal.searchLimits.admitSearch, { visitor, address });
    // Counted once admitted: refusals by the limits write nothing, so a flood
    // of them cannot fill the table.
    const started = Date.now();
    let answered: Awaited<ReturnType<typeof answerWithUsage>>;
    try {
      answered = await answerWithUsage(ctx, { query, filters, metered: true });
    } catch (error) {
      await recordMetric(ctx, { kind: "failed" }, started);
      throw error;
    }
    await recordMetric(ctx, outcomeOf(answered), started);
    return answered.response;
  },
});

/**
 * What the public search answers, after its limits: the reference, or ranked
 * text results. Evaluation (`lib/search/evaluate.ts`) runs the same path.
 */
export async function answer(
  ctx: ActionCtx,
  args: Omit<TextQuery, "limit">,
): Promise<SearchResponse> {
  return (await answerWithUsage(ctx, args)).response;
}

/**
 * The answer, the tokens its query vector cost, and why vectors were
 * unavailable if they were: for evaluation and metrics.
 */
export async function answerWithUsage(
  ctx: ActionCtx,
  args: Omit<TextQuery, "limit">,
): Promise<{
  response: SearchResponse;
  queryTokens: number;
  degradedReason?: RankedSearch["degradedReason"];
}> {
  const asReference: SearchResponse | null = await ctx.runQuery(api.search.reference, {
    query: args.query,
  });
  if (asReference) return { response: asReference, queryTokens: 0 };
  const ranked = await rankText(ctx, args);
  const results: SearchHit[] = await ctx.runQuery(internal.search.hits, {
    items: ranked.results.map(({ passageId, matchType }) => ({ passageId, matchType })),
  });
  const scope = scopeOf(args.filters);
  const linked: LinkedPassages =
    results.length && scope
      ? await ctx.runQuery(internal.related.linked, {
          seeds: results.map((hit) => ({ span: hit.span, label: hit.label })),
          exclude: results.map((hit) => hit.span),
          scope,
        })
      : { hits: [], credit: null };
  return {
    response: {
      kind: "results",
      mode: ranked.mode,
      results,
      linked: linked.hits,
      linkedCredit: linked.credit,
    },
    queryTokens: ranked.queryTokens,
    ...(ranked.degradedReason && { degradedReason: ranked.degradedReason }),
  };
}

/** How an answered search went, for metrics: nothing of the query or results. */
function outcomeOf(answered: Awaited<ReturnType<typeof answerWithUsage>>): SearchOutcome {
  const { response, queryTokens, degradedReason } = answered;
  if (response.kind !== "results") return { kind: "refused-query" };
  if (response.mode === "reference") return { kind: "reference" };
  return {
    kind: "ranked",
    mode: response.mode,
    ...(degradedReason && { degradedReason }),
    empty: response.results.length === 0,
    queryTokens,
  };
}

/** Adds the search to the hourly counts; a failure here never fails the search. */
async function recordMetric(ctx: ActionCtx, outcome: SearchOutcome, started: number) {
  try {
    await ctx.runMutation(internal.searchMetrics.record, {
      outcome,
      latencyMs: Date.now() - started,
    });
  } catch {
    console.warn("Could not record search metrics");
  }
}
