/**
 * The cross-reference graph from one canonical verse (plan section 9, "Graph
 * explorer"; docs/decisions/0012). Published references only, in the
 * dataset's order, bounded and deduplicated as related passages are (ADR
 * 0011): a first view of 12, up to 36 direct references, and one hop of up to
 * 4 from at most 8 of them. Without approved credit wording, nothing is shown.
 */
import { v } from "convex/values";

import { query } from "./_generated/server";
import { GRAPH, directCount, nodeId } from "./lib/explore";
import { mayShowCrossReferences } from "./lib/ingest/datasets";
import {
  type CrossReferenceCredit,
  creditFor,
  MAX_SOURCE_VERSES,
  parseVerseKey,
  publishedTargets,
  referenceOf,
  sourceVerses,
  type Span,
  type Target,
} from "./lib/related";
import { referenceHit, type SearchHit } from "./lib/search/hits";
import { formatReference } from "./lib/search/reference";
import { resolveReference } from "./lib/search/resolve";

const span = v.object({ start: v.string(), end: v.string() });

/** What one expanded reference added, or why it could not be expanded. */
export type Expansion = { status: "ok"; added: number } | { status: "too-long"; limit: number };

export type GraphNode = {
  /** `MRK.7.19`, or `MRK.7.15-MRK.7.19` for a range. */
  id: string;
  span: Span;
  /** Such as `Mark 7:15–19`. */
  label: string;
  /** The node that lists this one; `null` for the starting verse. */
  from: string | null;
  /** Set on a direct reference once it has been expanded. */
  expansion?: Expansion;
};

export type Graph =
  /** No credit wording is approved: show nothing. */
  | { status: "unavailable" }
  | { status: "not-found" }
  | {
      status: "ok";
      origin: GraphNode;
      /** Direct references in the dataset's order, then each expansion's. */
      nodes: GraphNode[];
      /** Distinct direct references the verse has, shown or not. */
      total: number;
      /** Direct references shown. */
      shown: number;
      credit: CrossReferenceCredit | null;
    };

const labelOf = (target: Span) => formatReference(referenceOf(target)!);

async function originVerse(ctx: Parameters<typeof sourceVerses>[0], verseKey: string) {
  if (!parseVerseKey(verseKey)) return null;
  return ctx.db
    .query("verses")
    .withIndex("by_key", (q) => q.eq("key", verseKey))
    .unique();
}

/** The starting verse's label, or `null` if there is none or nothing may be shown. */
export const origin = query({
  args: { verseKey: v.string() },
  handler: async (ctx, { verseKey }) => {
    if (!mayShowCrossReferences()) return null;
    const verse = await originVerse(ctx, verseKey);
    if (!verse) return null;
    return { key: verse.key, label: labelOf({ start: verse.key, end: verse.key }) };
  },
});

/**
 * The graph from `verseKey`: its first `shown` direct references, and up to
 * `GRAPH.perHop` more from each direct reference in `expanded`, in that order.
 * Ids in `expanded` that are not shown direct references are ignored.
 */
export const graph = query({
  args: {
    verseKey: v.string(),
    shown: v.optional(v.number()),
    expanded: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args): Promise<Graph> => {
    if (!mayShowCrossReferences()) return { status: "unavailable" };
    const verse = await originVerse(ctx, args.verseKey);
    if (!verse) return { status: "not-found" };
    const start: Span = { start: verse.key, end: verse.key };
    const originNode: GraphNode = { id: verse.key, span: start, label: labelOf(start), from: null };

    const direct = await publishedTargets(ctx, [{ id: verse._id }], { exclude: [start] });
    const shown = direct.slice(0, directCount(args.shown, direct.length));
    const nodes: GraphNode[] = shown.map((target) => ({
      id: nodeId(target),
      span: { start: target.start, end: target.end },
      label: labelOf(target),
      from: originNode.id,
    }));

    // One hop: a later expansion never repeats a node already in the graph.
    const blocked: Span[] = [start, ...shown];
    const linked: Target[] = [...shown];
    const wanted = [...new Set(args.expanded ?? [])];
    let expandedCount = 0;
    for (const id of wanted) {
      if (expandedCount >= GRAPH.maxExpanded) break;
      const parent = nodes.find((node) => node.id === id && node.from === originNode.id);
      if (!parent) continue;
      expandedCount++;
      const sources = await sourceVerses(ctx, parent.span);
      if (!sources.ok) {
        parent.expansion =
          sources.reason === "too-long"
            ? { status: "too-long", limit: MAX_SOURCE_VERSES }
            : { status: "ok", added: 0 };
        continue;
      }
      const children = await publishedTargets(ctx, sources.verses, {
        exclude: blocked,
        limit: GRAPH.perHop,
      });
      parent.expansion = { status: "ok", added: children.length };
      for (const child of children) {
        nodes.push({
          id: nodeId(child),
          span: { start: child.start, end: child.end },
          label: labelOf(child),
          from: parent.id,
        });
        blocked.push(child);
        linked.push(child);
      }
    }

    return {
      status: "ok",
      origin: originNode,
      nodes,
      total: direct.length,
      shown: shown.length,
      credit: await creditFor(ctx, linked),
    };
  },
});

/**
 * One node's exact text, as an exact reference result is shown: the stored
 * text from the readable translation that has the most of its verses.
 */
export const passage = query({
  args: { span },
  handler: async (ctx, args): Promise<SearchHit | null> => {
    const reference = referenceOf(args.span);
    if (!reference) return null;
    const resolved = await resolveReference(ctx, reference);
    if (!resolved.ok) return null;
    return referenceHit(ctx, resolved);
  },
});
