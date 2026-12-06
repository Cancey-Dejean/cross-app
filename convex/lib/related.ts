/**
 * Related passages from published cross-references (plan section 8, step 7;
 * docs/decisions/0011). Edges are read from a passage's own verses and kept in
 * the dataset's order (`rank`), never by score. A target is dropped if it
 * shares a verse with the passage itself or with a target kept before it, and
 * every list is bounded. Nothing is returned unless the dataset has approved
 * credit wording.
 */
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { canonicalOrder, findBook } from "./ingest/books";
import {
  CROSS_REFERENCE_DATASET,
  type DatasetCredit,
  datasetCredit,
} from "./ingest/datasets";
import type { SearchScope } from "./search/filters";
import { referenceHit, type SearchHit } from "./search/hits";
import { formatReference, type Reference } from "./search/reference";
import { resolveReference } from "./search/resolve";

/**
 * Edges read per source verse. The index is not in the dataset's order, so a
 * verse with more would lose some at random; Psalm 119, the largest chapter
 * seen, averages 12 a verse (ADR 0010).
 */
export const MAX_EDGES_PER_VERSE = 1000;

/** Passages longer than this are not expanded. Contextual passages have at most 8. */
export const MAX_SOURCE_VERSES = 10;

/** Cross-references listed under one passage. */
export const PER_PASSAGE = 10;

/** Search expansion: the results expanded, how many each may add, and in all. */
export const EXPANSION = { seeds: 3, perSeed: 2, total: 6 } as const;

/** First and last canonical verse keys, such as `LEV.11.7`. */
export type Span = { start: string; end: string };

/** The credit for the shown links, and when their chapters were retrieved. */
export type CrossReferenceCredit = DatasetCredit & {
  retrievedFrom: number;
  retrievedTo: number;
};

type Key = { bookKey: string; chapter: number; verse: number };

/** `LEV.11.7` as its parts, or `null` if it is not a canonical verse key. */
export function parseVerseKey(key: string): Key | null {
  const match = /^([1-3A-Z]{3})\.(\d{1,3})\.(\d{1,3})$/.exec(key);
  if (!match || !findBook(match[1])) return null;
  const [chapter, verse] = [Number(match[2]), Number(match[3])];
  if (chapter < 1 || verse < 1) return null;
  return { bookKey: match[1], chapter, verse };
}

function position(key: string) {
  const parts = parseVerseKey(key)!;
  return canonicalOrder(findBook(parts.bookKey)!.order, parts.chapter, parts.verse);
}

const overlaps = (a: [number, number], b: [number, number]) => a[0] <= b[1] && b[0] <= a[1];
const interval = (span: Span): [number, number] => [position(span.start), position(span.end)];

/** A span as a reference, or `null` if its keys are not one book, in order. */
export function referenceOf(span: Span): Reference | null {
  const start = parseVerseKey(span.start);
  const end = parseVerseKey(span.end);
  if (!start || !end || start.bookKey !== end.bookKey) return null;
  if (position(span.start) > position(span.end)) return null;
  return {
    bookKey: start.bookKey,
    start: { chapter: start.chapter, verse: start.verse },
    end: { chapter: end.chapter, verse: end.verse },
  };
}

export type SourceVerses =
  | { ok: true; verses: { id: Id<"verses">; key: string }[] }
  | { ok: false; reason: "not-found" | "too-long" };

/** The canonical verses of a passage whose cross-references are wanted. */
export async function sourceVerses(ctx: QueryCtx, span: Span): Promise<SourceVerses> {
  const reference = referenceOf(span);
  if (!reference) return { ok: false, reason: "not-found" };
  const resolved = await resolveReference(ctx, reference);
  if (!resolved.ok) return { ok: false, reason: "not-found" };
  if (resolved.verses.length > MAX_SOURCE_VERSES) return { ok: false, reason: "too-long" };
  return { ok: true, verses: resolved.verses };
}

export type Target = Span & {
  startId: Id<"verses">;
  endId: Id<"verses">;
  /** The chapter import that wrote the edge: where it came from, and when. */
  importId: Id<"crossReferenceChapters">;
};

/**
 * Published targets of `sources`, in the dataset's order. Each verse's list is
 * in its order; across verses, every first reference comes before any second
 * one, and ties go to the earlier verse. Targets overlapping `exclude` or a
 * target kept before them are dropped. Stops after `limit` targets, if given.
 */
export async function publishedTargets(
  ctx: QueryCtx,
  sources: readonly { id: Id<"verses"> }[],
  options: {
    exclude: readonly Span[];
    accept?: (target: Target) => boolean;
    limit?: number;
  },
): Promise<Target[]> {
  const lists = await Promise.all(
    sources.map(({ id }) =>
      ctx.db
        .query("crossReferences")
        .withIndex("by_source", (q) =>
          q
            .eq("sourceVerseId", id)
            .eq("dataset", CROSS_REFERENCE_DATASET)
            .eq("relationType", "published"),
        )
        .take(MAX_EDGES_PER_VERSE),
    ),
  );
  const edges = lists
    .flatMap((list, verse) => list.map((edge) => ({ edge, verse })))
    .sort((a, b) => a.edge.rank - b.edge.rank || a.verse - b.verse)
    .map(({ edge }) => edge);

  const keys = new Map<Id<"verses">, string | null>();
  const keyOf = async (id: Id<"verses">) => {
    if (!keys.has(id)) keys.set(id, (await ctx.db.get(id))?.key ?? null);
    return keys.get(id)!;
  };

  const blocked = options.exclude.map(interval);
  const kept: Target[] = [];
  for (const edge of edges) {
    if (options.limit !== undefined && kept.length >= options.limit) break;
    const [start, end] = await Promise.all([
      keyOf(edge.targetStartVerseId),
      keyOf(edge.targetEndVerseId),
    ]);
    if (!start || !end) continue;
    const target: Target = {
      start,
      end,
      startId: edge.targetStartVerseId,
      endId: edge.targetEndVerseId,
      importId: edge.importId,
    };
    const span = interval(target);
    if (blocked.some((other) => overlaps(other, span))) continue;
    if (options.accept && !options.accept(target)) continue;
    kept.push(target);
    blocked.push(span);
  }
  return kept;
}

/** Whether a target lies inside a search's filters. */
export function inScope(target: Span, scope: SearchScope) {
  const book = findBook(parseVerseKey(target.start)!.bookKey)!;
  if (scope.bookKey !== undefined && book.key !== scope.bookKey) return false;
  return scope.testament === undefined || book.testament === scope.testament;
}

/**
 * A target as a result, with the exact text of its verses from the readable
 * translation that has the most of them. `null` if none has any.
 */
export async function targetHit(
  ctx: QueryCtx,
  target: Target,
  linkedFrom?: string,
): Promise<SearchHit | null> {
  const [first, last] = await Promise.all([ctx.db.get(target.startId), ctx.db.get(target.endId)]);
  if (!first || !last) return null;
  const reference = referenceOf(target)!;
  let verses: Pick<Doc<"verses">, "_id" | "key">[];
  if (first.chapterId === last.chapterId) {
    verses = await ctx.db
      .query("verses")
      .withIndex("by_chapter_and_order", (q) =>
        q.eq("chapterId", first.chapterId).gte("order", first.order).lte("order", last.order),
      )
      .collect();
  } else {
    // Stored ranges keep to one chapter (ADR 0010); this is only a fallback.
    const resolved = await resolveReference(ctx, reference);
    if (!resolved.ok) return null;
    verses = resolved.verses.map(({ id, key }) => ({ _id: id, key }));
  }
  const hit = await referenceHit(ctx, {
    ok: true,
    label: formatReference(reference),
    reference,
    verses: verses.map((row) => ({ id: row._id, key: row.key })),
  });
  if (!hit) return null;
  return {
    ...hit,
    key: `xref:${target.start}-${target.end}`,
    matchType: "crossReference",
    ...(linkedFrom !== undefined && { linkedFrom }),
  };
}

/**
 * The approved credit, with the retrieval dates of the chapters the shown
 * links came from. `null` when nothing is shown or no wording is approved.
 */
export async function creditFor(
  ctx: QueryCtx,
  shown: readonly Pick<Target, "importId">[],
): Promise<CrossReferenceCredit | null> {
  const credit = datasetCredit(CROSS_REFERENCE_DATASET);
  if (!credit || !shown.length) return null;
  const imports = await Promise.all(
    [...new Set(shown.map((target) => target.importId))].map((id) => ctx.db.get(id)),
  );
  const dates = imports.flatMap((row) => (row ? [row.provenance.retrievedAt] : []));
  if (!dates.length) return null;
  return { ...credit, retrievedFrom: Math.min(...dates), retrievedTo: Math.max(...dates) };
}
