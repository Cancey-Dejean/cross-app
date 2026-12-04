/**
 * Related passages from published cross-references (docs/decisions/0011): the
 * list under one passage, and search's one-hop expansion of its best results.
 * Both are bounded, deduplicated and in the dataset's order, and both carry
 * the approved credit; without approved wording they return nothing.
 */
import { v } from "convex/values";

import { internalQuery, query } from "./_generated/server";
import { mayShowCrossReferences } from "./lib/ingest/datasets";
import { searchScope } from "./lib/search/filters";
import type { SearchHit } from "./lib/search/hits";
import {
  type CrossReferenceCredit,
  creditFor,
  EXPANSION,
  inScope,
  MAX_SOURCE_VERSES,
  PER_PASSAGE,
  publishedTargets,
  sourceVerses,
  type Span,
  type Target,
  targetHit,
} from "./lib/related";

const span = v.object({ start: v.string(), end: v.string() });

export type PassageCrossReferences =
  /** No credit wording is approved: show nothing. */
  | { status: "unavailable" }
  | { status: "not-found" }
  /** Longer than `limit` verses: not expanded. */
  | { status: "too-long"; limit: number }
  | {
      status: "ok";
      /** At most `PER_PASSAGE`, in the dataset's order. */
      items: SearchHit[];
      /** How many distinct targets the passage has, shown or not. */
      total: number;
      credit: CrossReferenceCredit | null;
    };

async function hydrate(
  ctx: Parameters<typeof targetHit>[0],
  picked: readonly { target: Target; linkedFrom?: string }[],
) {
  const hits = await Promise.all(
    picked.map(({ target, linkedFrom }) => targetHit(ctx, target, linkedFrom)),
  );
  return hits.filter((hit) => hit !== null);
}

/** The published cross-references of one passage, such as a search result. */
export const forPassage = query({
  args: { span },
  handler: async (ctx, args): Promise<PassageCrossReferences> => {
    if (!mayShowCrossReferences()) return { status: "unavailable" };
    const sources = await sourceVerses(ctx, args.span);
    if (!sources.ok) {
      return sources.reason === "too-long"
        ? { status: "too-long", limit: MAX_SOURCE_VERSES }
        : { status: "not-found" };
    }
    const targets = await publishedTargets(ctx, sources.verses, { exclude: [args.span] });
    const shown = targets.slice(0, PER_PASSAGE);
    return {
      status: "ok",
      items: await hydrate(ctx, shown.map((target) => ({ target }))),
      total: targets.length,
      credit: await creditFor(ctx, shown),
    };
  },
});

export type LinkedPassages = { hits: SearchHit[]; credit: CrossReferenceCredit | null };

/**
 * Search's one-hop expansion (plan section 8, step 7): up to `perSeed`
 * cross-references from each of the first `seeds` results, `total` in all,
 * none overlapping a result or each other, and inside the search's filters.
 */
export const linked = internalQuery({
  args: {
    seeds: v.array(v.object({ span, label: v.string() })),
    /** Every result's span: a linked passage never repeats a result's verses. */
    exclude: v.array(span),
    scope: searchScope,
  },
  handler: async (ctx, { seeds, exclude, scope }): Promise<LinkedPassages> => {
    if (!mayShowCrossReferences()) return { hits: [], credit: null };
    const blocked: Span[] = [...exclude];
    const picked: { target: Target; linkedFrom: string }[] = [];
    for (const seed of seeds.slice(0, EXPANSION.seeds)) {
      const room = EXPANSION.total - picked.length;
      if (room <= 0) break;
      const sources = await sourceVerses(ctx, seed.span);
      if (!sources.ok) continue;
      const targets = await publishedTargets(ctx, sources.verses, {
        exclude: blocked,
        accept: (target) => inScope(target, scope),
        limit: Math.min(EXPANSION.perSeed, room),
      });
      for (const target of targets) {
        picked.push({ target, linkedFrom: seed.label });
        blocked.push(target);
      }
    }
    const hits = await hydrate(ctx, picked);
    return { hits, credit: await creditFor(ctx, picked.map(({ target }) => target)) };
  },
});
