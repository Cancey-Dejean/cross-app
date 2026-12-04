/**
 * The parallel comparison (plan section 9): one row per canonical verse, one
 * cell per translation. Cells come from `verseMappings`, never from matching
 * verse numbers, so a verse another translation numbers differently still
 * lines up (ADR 0003). Public and read-only, like the reader.
 */
import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { query } from "./_generated/server";
import { canonicalVerses, chapterContent, textsOf } from "./lib/chapters";
import { findBook } from "./lib/ingest/books";
import { parseCanonicalKey } from "./lib/ingest/versification";
import { readableTranslations } from "./lib/translations";

/** A translation's own verse: its book, chapter and number. */
type Own = { book: string; bookTitle: string; chapter: number; verse: number };

export type CompareCell =
  /** `own` is where the translation prints it, which may be another number. */
  | { kind: "text"; text: string; own: Own }
  /** One text covers several verses: it is shown in the row for verse `in`. */
  | { kind: "covered"; in: number }
  /** The translation has no text for this canonical verse. */
  | { kind: "missing" };

function ownOf(sourceReference: string): Own {
  const { bookKey, chapter, verse } = parseCanonicalKey(sourceReference);
  const book = findBook(bookKey)!;
  return { book: book.slug, bookTitle: book.title, chapter, verse };
}

export const chapter = query({
  args: { book: v.string(), chapter: v.number() },
  handler: async (ctx, args) => {
    const book = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", args.book))
      .unique();
    if (!book) return null;
    const canonical = await canonicalVerses(ctx, book._id, args.chapter);
    if (!canonical) return null;

    // Columns: readable translations that have this chapter, in allowlist order.
    const columns: { translation: Doc<"translations">; retrievedAt: number }[] = [];
    for (const translation of await readableTranslations(ctx)) {
      const content = await chapterContent(ctx, translation, book.key, args.chapter);
      if (content) columns.push({ translation, retrievedAt: content.provenance.retrievedAt });
    }
    if (columns.length === 0) return null;

    // Where each text was first shown, so a text that covers several verses
    // is shown once.
    const shownIn = new Map<Id<"verseTexts">, number>();
    const rows = [];
    for (const verse of canonical) {
      const number = Number(verse.label);
      const texts = await textsOf(ctx, verse);
      const cells: CompareCell[] = columns.map(({ translation }) => {
        const row = texts.find((t) => t.translationId === translation._id);
        if (!row) return { kind: "missing" };
        const first = shownIn.get(row._id);
        if (first !== undefined) return { kind: "covered", in: first };
        shownIn.set(row._id, number);
        return { kind: "text", text: row.text, own: ownOf(row.sourceReference) };
      });
      // A number no translation has text for is left out, as in the reader.
      if (cells.some((cell) => cell.kind !== "missing")) rows.push({ number, cells });
    }

    return {
      book: { slug: book.slug, title: book.title },
      chapter: args.chapter,
      translations: columns.map(({ translation, retrievedAt }) => ({
        slug: translation.slug,
        shortName: translation.shortName,
        name: translation.name,
        attribution: translation.attribution ?? "",
        retrievedAt,
      })),
      rows,
    };
  },
});
