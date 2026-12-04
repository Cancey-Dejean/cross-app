/**
 * Public, read-only queries for the chapter reader. They return a translation
 * only when it is both enabled and on the allowlist.
 */
import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { counterpartsOf, type Holder } from "./lib/counterparts";
import { findBook } from "./lib/ingest/books";
import { readableTranslations } from "./lib/translations";

function chapterContent(
  ctx: QueryCtx,
  translation: Doc<"translations">,
  bookKey: string,
  number: number,
) {
  return ctx.db
    .query("chapterContents")
    .withIndex("by_translation_and_chapter", (q) =>
      q
        .eq("translationId", translation._id)
        .eq("bookKey", bookKey)
        .eq("number", number),
    )
    .unique();
}

/** The books and chapter numbers a translation has, in canonical order. */
async function contentsOf(ctx: QueryCtx, translation: Doc<"translations">) {
  const rows = await ctx.db
    .query("translationBooks")
    .withIndex("by_translation_and_order", (q) =>
      q.eq("translationId", translation._id),
    )
    .collect();
  return rows.map((row) => {
    const book = findBook(row.bookKey)!;
    return { slug: book.slug, title: book.title, chapters: row.chapters };
  });
}

export const navigation = query({
  args: { translation: v.string() },
  handler: async (ctx, args) => {
    const translations = await readableTranslations(ctx);
    const current = translations.find((t) => t.slug === args.translation);
    return current ? await contentsOf(ctx, current) : null;
  },
});

export const chapter = query({
  args: { translation: v.string(), book: v.string(), chapter: v.number() },
  handler: async (ctx, args) => {
    const translations = await readableTranslations(ctx);
    const current = translations.find((t) => t.slug === args.translation);
    if (!current) return null;
    const book = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", args.book))
      .unique();
    if (!book) return null;
    // Chapter layouts are read more than once: for the page, for which
    // translations have the chapter, and for where a verse is missing.
    const layouts = new Map<string, Promise<Doc<"chapterContents"> | null>>();
    const contentOf = (
      translation: Doc<"translations">,
      bookKey: string,
      chapter: number,
    ) => {
      const key = `${translation._id}/${bookKey}/${chapter}`;
      if (!layouts.has(key)) {
        layouts.set(key, chapterContent(ctx, translation, bookKey, chapter));
      }
      return layouts.get(key)!;
    };
    const content = await contentOf(current, book.key, args.chapter);
    const canonicalChapter = await ctx.db
      .query("chapters")
      .withIndex("by_book_and_number", (q) =>
        q.eq("bookId", book._id).eq("number", args.chapter),
      )
      .unique();
    if (!content || !canonicalChapter) return null;

    const canonical = await ctx.db
      .query("verses")
      .withIndex("by_chapter_and_order", (q) =>
        q.eq("chapterId", canonicalChapter._id),
      )
      .collect();

    // For each canonical verse, the translation's own text that covers it.
    const numbers = [];
    const texts = new Map<string, Doc<"verseTexts">>();
    const holders = new Map<Id<"verses">, Holder[]>();
    for (const verse of canonical) {
      const mappings = await ctx.db
        .query("verseMappings")
        .withIndex("by_verse_and_order", (q) => q.eq("verseId", verse._id))
        .collect();
      let source: string | null = null;
      const elsewhere: string[] = [];
      const held: Holder[] = [];
      holders.set(verse._id, held);
      for (const mapping of mappings) {
        const row = await ctx.db.get(mapping.verseTextId);
        if (!row) continue;
        if (translations.some((t) => t._id === row.translationId)) {
          held.push({ translationId: row.translationId, sourceReference: row.sourceReference });
        }
        if (row.translationId === current._id) {
          source = row.sourceReference;
          texts.set(row.sourceReference, row);
        } else {
          const other = translations.find((t) => t._id === row.translationId);
          if (other) elsewhere.push(other.slug);
        }
      }
      numbers.push({
        number: Number(verse.label),
        sourceReference: source,
        elsewhere,
      });
    }

    // The translation's own verses may map outside this canonical chapter.
    for (const block of content.blocks) {
      if (block.type !== "verse" || texts.has(block.sourceReference)) continue;
      const row = await ctx.db
        .query("verseTexts")
        .withIndex("by_translation_and_sourceReference", (q) =>
          q
            .eq("translationId", current._id)
            .eq("sourceReference", block.sourceReference),
        )
        .unique();
      if (row) texts.set(row.sourceReference, row);
    }

    const available = [];
    for (const translation of translations) {
      if (await contentOf(translation, book.key, args.chapter)) {
        available.push({
          slug: translation.slug,
          shortName: translation.shortName,
          name: translation.name,
        });
      }
    }

    const counterparts = await counterpartsOf(ctx, {
      current,
      translations,
      canonical,
      holders,
      texts,
      own: content.blocks.flatMap((b) =>
        b.type === "verse" ? [b.sourceReference] : [],
      ),
      contentOf,
    });

    return {
      translation: {
        slug: current.slug,
        shortName: current.shortName,
        name: current.name,
        attribution: current.attribution ?? "",
      },
      book: { slug: book.slug, title: book.title, name: content.bookName },
      chapter: content.number,
      retrievedAt: content.provenance.retrievedAt,
      blocks: content.blocks,
      verses: [...texts.values()].map((row) => ({
        sourceReference: row.sourceReference,
        segments: row.segments,
      })),
      numbers,
      translations: available,
      counterparts,
    };
  },
});
