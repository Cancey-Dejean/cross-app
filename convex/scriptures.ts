/**
 * Internal mutations for the scripture upserts in `lib/writers.ts`. A browser
 * cannot call them.
 */
import { internalMutation } from "./_generated/server";
import * as fields from "./lib/fields";
import * as writers from "./lib/writers";

export const upsertBook = internalMutation({
  args: fields.book,
  handler: writers.upsertBook,
});

export const upsertChapter = internalMutation({
  args: fields.chapter,
  handler: writers.upsertChapter,
});

export const upsertVerse = internalMutation({
  args: fields.verse,
  handler: writers.upsertVerse,
});

export const upsertTranslation = internalMutation({
  args: fields.translationMetadata,
  handler: writers.upsertTranslation,
});

export const upsertVerseText = internalMutation({
  args: fields.verseText,
  handler: writers.upsertVerseText,
});

export const upsertVerseMapping = internalMutation({
  args: fields.verseMapping,
  handler: writers.upsertVerseMapping,
});

export const upsertPassage = internalMutation({
  args: fields.passageInput,
  handler: writers.upsertPassage,
});

export const upsertCrossReference = internalMutation({
  args: fields.crossReference,
  handler: writers.upsertCrossReference,
});
