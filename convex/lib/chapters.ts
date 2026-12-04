/** Reading stored chapters: a translation's layout and the canonical verses. */
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** A translation's layout of one chapter, or null if it doesn't have it. */
export function chapterContent(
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

/** A canonical chapter's verses in order, or null if there is no such chapter. */
export async function canonicalVerses(ctx: QueryCtx, bookId: Id<"books">, number: number) {
  const chapter = await ctx.db
    .query("chapters")
    .withIndex("by_book_and_number", (q) => q.eq("bookId", bookId).eq("number", number))
    .unique();
  if (!chapter) return null;
  return await ctx.db
    .query("verses")
    .withIndex("by_chapter_and_order", (q) => q.eq("chapterId", chapter._id))
    .collect();
}

/** Every translation's text of a canonical verse, in mapping order. */
export async function textsOf(ctx: QueryCtx, verse: Doc<"verses">) {
  const mappings = await ctx.db
    .query("verseMappings")
    .withIndex("by_verse_and_order", (q) => q.eq("verseId", verse._id))
    .collect();
  const texts: Doc<"verseTexts">[] = [];
  for (const mapping of mappings) {
    const row = await ctx.db.get(mapping.verseTextId);
    if (row) texts.push(row);
  }
  return texts;
}
