/**
 * Rebuilds passages from stored chapters, for chapters imported before
 * passages existed or after `CHUNKING_VERSION` changes. Importing a chapter
 * already rebuilds its own passages. Reads only the database: no source calls.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { syncChapterPassages } from "./lib/passages/sync";
import { requireRecordedApproval } from "./lib/translations";

/** Chapters per transaction. Psalm 119 is the longest at 176 verses. */
const CHAPTERS_PER_STEP = 4;

type Step = {
  next: number | null;
  total: number;
  written: number;
  unchanged: number;
  removed: number;
};

/**
 * Rebuilds one translation's passages, a few chapters per step, starting at
 * chapter `from` in canonical order and scheduling the next step itself.
 * Running it again changes nothing that is already up to date.
 */
export const rebuild = internalMutation({
  args: { translationCode: v.string(), from: v.optional(v.number()) },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, { translationCode, from = 0 }): Promise<Step> => {
    const { approved, translation } = await requireRecordedApproval(
      ctx,
      translationCode,
    );
    const books = await ctx.db
      .query("translationBooks")
      .withIndex("by_translation_and_order", (q) =>
        q.eq("translationId", translation._id),
      )
      .collect();
    const chapters = books.flatMap((book) =>
      book.chapters.map((number) => ({ bookKey: book.bookKey, number })),
    );

    const step: Step = { next: null, total: chapters.length, written: 0, unchanged: 0, removed: 0 };
    const batch = chapters.slice(from, from + CHAPTERS_PER_STEP);
    for (const { bookKey, number } of batch) {
      const counts = await syncChapterPassages(ctx, translation._id, bookKey, number);
      step.written += counts.written;
      step.unchanged += counts.unchanged;
      step.removed += counts.removed;
    }
    const next = from + batch.length;
    if (next < chapters.length) {
      step.next = next;
      await ctx.scheduler.runAfter(0, internal.passages.rebuild, {
        translationCode: approved.code,
        from: next,
      });
    }
    console.log(`passages:rebuild ${approved.code} ${next}/${chapters.length}`, step);
    return step;
  },
});
