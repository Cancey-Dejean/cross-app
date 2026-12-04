/**
 * Turns ranked passages and resolved references into results a page can show:
 * a label, the exact verse text, the translation, and where to read it. The
 * text is always the stored text; nothing here writes or rewords scripture.
 */
import type { Doc, Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { findBook } from "../ingest/books";
import { chapterHref } from "../links";
import { readableTranslations } from "../translations";
import { formatReference } from "./reference";
import type { Resolved } from "./resolve";

/**
 * How a result was found. `crossReference`: a published cross-reference of
 * another result (`convex/lib/related.ts`), not a match for the query.
 */
export type MatchType = "hybrid" | "keyword" | "semantic" | "reference" | "crossReference";

export type SearchHit = {
  /** Stable within one response: the passage key, or the reference label. */
  key: string;
  /** Such as `Mark 7:18–23`. */
  label: string;
  /** The verses' exact text, in order. */
  text: string;
  translation: { slug: string; shortName: string; name: string };
  bookKey: string;
  /** The chapter the reading pane opens, and the verses it marks. */
  chapter: { book: string; number: number; title: string };
  /** `to` is `null` when the marked verses run to the end of the chapter. */
  marked: { from: number; to: number | null };
  /** The chapter reader at the first marked verse. */
  href: string;
  /** Its first and last canonical verse keys, such as `MRK.7.18`. */
  span: { start: string; end: string };
  matchType: MatchType;
  /** For a cross-reference: the label of the result that lists it. */
  linkedFrom?: string;
};

function translationOf(row: Doc<"translations">) {
  return { slug: row.slug, shortName: row.shortName, name: row.name };
}


/** `MRK.7.18` as its parts. */
function parseKey(key: string) {
  const [bookKey, chapter, verse] = key.split(".");
  return { bookKey, chapter: Number(chapter), verse: Number(verse) };
}

/** A ranked passage as a result. A passage never crosses a chapter. */
export async function passageHit(
  ctx: QueryCtx,
  passageId: Id<"passages">,
  matchType: MatchType,
): Promise<SearchHit | null> {
  const passage = await ctx.db.get(passageId);
  if (!passage) return null;
  const translation = await ctx.db.get(passage.translationId);
  if (!translation) return null;
  const start = parseKey(passage.startVerseKey);
  const end = parseKey(passage.endVerseKey);
  const book = findBook(start.bookKey)!;
  return {
    key: passage.key,
    label: formatReference({
      bookKey: start.bookKey,
      start: { chapter: start.chapter, verse: start.verse },
      end: { chapter: end.chapter, verse: end.verse },
    }),
    // Passages store their verses' text joined in order (`chunk.ts`).
    text: passage.searchText,
    translation: translationOf(translation),
    bookKey: start.bookKey,
    chapter: { book: book.slug, number: start.chapter, title: book.title },
    marked: { from: start.verse, to: end.verse },
    href: chapterHref(translation.slug, book.slug, start.chapter, start.verse),
    span: { start: passage.startVerseKey, end: passage.endVerseKey },
    matchType,
  };
}

/**
 * A resolved reference as one result, in the readable translation that has the
 * most of its verses: the BSB unless it leaves verses out, as it does Mark 7:16.
 * `null` if no readable translation has any of them.
 */
export async function referenceHit(
  ctx: QueryCtx,
  resolved: Extract<Resolved, { ok: true }>,
): Promise<SearchHit | null> {
  const { reference, verses, label } = resolved;
  let best: { translation: Doc<"translations">; texts: Doc<"verseTexts">[] } | null = null;
  for (const translation of await readableTranslations(ctx)) {
    const texts = new Map<Id<"verseTexts">, Doc<"verseTexts">>();
    for (const verse of verses) {
      const mappings = await ctx.db
        .query("verseMappings")
        .withIndex("by_verse_and_order", (q) => q.eq("verseId", verse.id))
        .collect();
      for (const mapping of mappings) {
        if (texts.has(mapping.verseTextId)) continue;
        const row = await ctx.db.get(mapping.verseTextId);
        if (row?.translationId === translation._id) texts.set(row._id, row);
      }
    }
    if (texts.size > (best?.texts.length ?? 0)) {
      best = { translation, texts: [...texts.values()] };
    }
  }
  if (!best) return null;

  const { start, end } = reference;
  const book = findBook(reference.bookKey)!;
  const from = start.verse ?? 1;
  const to = end.chapter === start.chapter ? (end.verse ?? null) : null;
  return {
    key: label,
    label,
    text: best.texts.map((row) => row.text).join(" "),
    translation: translationOf(best.translation),
    bookKey: reference.bookKey,
    chapter: { book: book.slug, number: start.chapter, title: book.title },
    marked: { from, to },
    href: chapterHref(best.translation.slug, book.slug, start.chapter, start.verse),
    span: { start: verses[0].key, end: verses[verses.length - 1].key },
    matchType: "reference",
  };
}
