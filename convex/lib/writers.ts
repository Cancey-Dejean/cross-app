/**
 * The upserts for the scripture tables, as plain functions so one mutation can
 * combine several in a single transaction. They are the only writers of these
 * tables.
 */
import type { ObjectType } from "convex/values";

import type { MutationCtx } from "../_generated/server";
import type * as fields from "./fields";
import { bookOfVerses } from "./passages/book";
import { requireDoc } from "./require";
import { writeUnique } from "./upsert";

export async function upsertBook(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.book>,
) {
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
}

export async function upsertChapter(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.chapter>,
) {
  await requireDoc(ctx, args.bookId);
  const existing = await ctx.db
    .query("chapters")
    .withIndex("by_book_and_number", (q) =>
      q.eq("bookId", args.bookId).eq("number", args.number),
    )
    .unique();
  return await writeUnique(ctx, "chapters", existing, args);
}

export async function upsertVerse(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.verse>,
) {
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
}

/**
 * Writes a translation's source metadata. It cannot approve or enable one: a new
 * translation starts disabled and pending (docs/decisions/0005). A change to the
 * license, its URL or the attribution sends it back to that state.
 */
export async function upsertTranslation(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.translationMetadata>,
) {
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
}

export async function upsertVerseText(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.verseText>,
) {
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
}

export async function upsertVerseMapping(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.verseMapping>,
) {
  await requireDoc(ctx, args.verseId);
  await requireDoc(ctx, args.verseTextId);
  const existing = await ctx.db
    .query("verseMappings")
    .withIndex("by_verseText_and_verse", (q) =>
      q.eq("verseTextId", args.verseTextId).eq("verseId", args.verseId),
    )
    .unique();
  return await writeUnique(ctx, "verseMappings", existing, args);
}

export async function upsertPassage(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.passageInput>,
) {
  await requireDoc(ctx, args.translationId);
  if (args.verseIds.length === 0) {
    throw new Error(`Passage ${args.key} has no verses`);
  }
  // Also checks that every verse exists and that they share one book.
  const book = await bookOfVerses(ctx, args.verseIds);
  const existing = await ctx.db
    .query("passages")
    .withIndex("by_translation_and_key", (q) =>
      q.eq("translationId", args.translationId).eq("key", args.key),
    )
    .unique();
  return await writeUnique(ctx, "passages", existing, { ...args, ...book });
}

export async function upsertCrossReference(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.crossReference>,
) {
  // Unresolved references are quarantined by the importer, never stored here.
  await requireDoc(ctx, args.sourceVerseId);
  await requireDoc(ctx, args.targetStartVerseId);
  await requireDoc(ctx, args.targetEndVerseId);
  await requireDoc(ctx, args.importId);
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
}

export async function upsertChapterContent(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.chapterContent>,
) {
  await requireDoc(ctx, args.translationId);
  const existing = await ctx.db
    .query("chapterContents")
    .withIndex("by_translation_and_chapter", (q) =>
      q
        .eq("translationId", args.translationId)
        .eq("bookKey", args.bookKey)
        .eq("number", args.number),
    )
    .unique();
  return await writeUnique(ctx, "chapterContents", existing, args);
}

export async function addTranslationChapter(
  ctx: MutationCtx,
  args: Omit<ObjectType<typeof fields.translationBook>, "chapters"> & {
    chapter: number;
  },
) {
  const { chapter, ...book } = args;
  await requireDoc(ctx, book.translationId);
  const existing = await ctx.db
    .query("translationBooks")
    .withIndex("by_translation_and_order", (q) =>
      q
        .eq("translationId", book.translationId)
        .eq("bookOrder", book.bookOrder),
    )
    .unique();
  const chapters = [...new Set([...(existing?.chapters ?? []), chapter])];
  chapters.sort((a, b) => a - b);
  return await writeUnique(ctx, "translationBooks", existing, {
    ...book,
    chapters,
  });
}
