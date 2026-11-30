/**
 * The only writers of the scripture tables. All are internal: a browser cannot
 * call them.
 */
import { internalMutation } from "./_generated/server";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";
import { writeUnique } from "./lib/upsert";

export const upsertBook = internalMutation({
  args: fields.book,
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("books")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    const sameSlug = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (sameSlug && sameSlug.key !== args.key) {
      throw new Error(`Slug "${args.slug}" belongs to book ${sameSlug.key}`);
    }
    return await writeUnique(ctx, "books", existing, args);
  },
});

export const upsertChapter = internalMutation({
  args: fields.chapter,
  handler: async (ctx, args) => {
    await requireDoc(ctx, args.bookId);
    const existing = await ctx.db
      .query("chapters")
      .withIndex("by_book_and_number", (q) =>
        q.eq("bookId", args.bookId).eq("number", args.number),
      )
      .unique();
    return await writeUnique(ctx, "chapters", existing, args);
  },
});

export const upsertVerse = internalMutation({
  args: fields.verse,
  handler: async (ctx, args) => {
    await requireDoc(ctx, args.bookId);
    const chapter = await requireDoc(ctx, args.chapterId);
    if (chapter.bookId !== args.bookId) {
      throw new Error(`Chapter of ${args.key} belongs to another book`);
    }
    const existing = await ctx.db
      .query("verses")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();
    return await writeUnique(ctx, "verses", existing, args);
  },
});

/**
 * Writes a translation's source metadata. It cannot approve or enable one: a new
 * translation starts disabled and pending (docs/decisions/0005). A change to the
 * license, its URL or the attribution sends it back to that state.
 */
export const upsertTranslation = internalMutation({
  args: fields.translationMetadata,
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("translations")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
    const keepsReview =
      existing !== null &&
      existing.license === args.license &&
      existing.licenseUrl === args.licenseUrl &&
      existing.attribution === args.attribution;
    return await writeUnique(ctx, "translations", existing, {
      ...args,
      enabled: keepsReview ? existing.enabled : false,
      rightsReview: keepsReview ? existing.rightsReview : { status: "pending" },
    });
  },
});

export const upsertVerseText = internalMutation({
  args: fields.verseText,
  handler: async (ctx, args) => {
    await requireDoc(ctx, args.translationId);
    const existing = await ctx.db
      .query("verseTexts")
      .withIndex("by_translation_and_sourceReference", (q) =>
        q
          .eq("translationId", args.translationId)
          .eq("sourceReference", args.sourceReference),
      )
      .unique();
    return await writeUnique(ctx, "verseTexts", existing, args);
  },
});

export const upsertVerseMapping = internalMutation({
  args: fields.verseMapping,
  handler: async (ctx, args) => {
    await requireDoc(ctx, args.verseId);
    await requireDoc(ctx, args.verseTextId);
    const existing = await ctx.db
      .query("verseMappings")
      .withIndex("by_verseText_and_verse", (q) =>
        q.eq("verseTextId", args.verseTextId).eq("verseId", args.verseId),
      )
      .unique();
    return await writeUnique(ctx, "verseMappings", existing, args);
  },
});

export const upsertPassage = internalMutation({
  args: fields.passage,
  handler: async (ctx, args) => {
    await requireDoc(ctx, args.translationId);
    if (args.verseIds.length === 0) {
      throw new Error(`Passage ${args.key} has no verses`);
    }
    for (const verseId of args.verseIds) await requireDoc(ctx, verseId);
    const existing = await ctx.db
      .query("passages")
      .withIndex("by_translation_and_key", (q) =>
        q.eq("translationId", args.translationId).eq("key", args.key),
      )
      .unique();
    return await writeUnique(ctx, "passages", existing, args);
  },
});

export const upsertCrossReference = internalMutation({
  args: fields.crossReference,
  handler: async (ctx, args) => {
    // Unresolved references are quarantined by the importer, never stored here.
    await requireDoc(ctx, args.sourceVerseId);
    await requireDoc(ctx, args.targetStartVerseId);
    await requireDoc(ctx, args.targetEndVerseId);
    const existing = await ctx.db
      .query("crossReferences")
      .withIndex("by_source", (q) =>
        q
          .eq("sourceVerseId", args.sourceVerseId)
          .eq("dataset", args.dataset)
          .eq("relationType", args.relationType)
          .eq("targetStartVerseId", args.targetStartVerseId)
          .eq("targetEndVerseId", args.targetEndVerseId),
      )
      .unique();
    return await writeUnique(ctx, "crossReferences", existing, args);
  },
});
