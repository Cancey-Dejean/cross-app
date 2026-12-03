/**
 * Adds search filter fields to passages and vectors written before P4.2. New
 * rows get them from their writers. Reads only the database; safe to rerun.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { vectorScopes } from "./lib/embeddings/registry";
import { bookOfPassage, bookOfVerses } from "./lib/passages/book";
import { requireDoc } from "./lib/require";

/** Rows per transaction. A passage reads up to 8 verses; a vector is 12 KB. */
const PAGE_SIZE = { passages: 128, embeddings_1536: 64 };

export const backfill = internalMutation({
  args: {
    table: v.union(v.literal("passages"), v.literal("embeddings_1536")),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { table, cursor = null }) => {
    const paginationOpts = { cursor, numItems: PAGE_SIZE[table] };
    let patched = 0;
    let page: { isDone: boolean; continueCursor: string };
    if (table === "passages") {
      const result = await ctx.db.query("passages").paginate(paginationOpts);
      for (const row of result.page) {
        if (row.bookKey !== undefined && row.testament !== undefined) continue;
        await ctx.db.patch(row._id, await bookOfVerses(ctx, row.verseIds));
        patched++;
      }
      page = result;
    } else {
      const result = await ctx.db.query("embeddings_1536").paginate(paginationOpts);
      for (const row of result.page) {
        if (row.bookScope !== undefined && row.testamentScope !== undefined) continue;
        const passage = await requireDoc(ctx, row.passageId);
        await ctx.db.patch(
          row._id,
          vectorScopes(row.modelConfigId, await bookOfPassage(ctx, passage)),
        );
        patched++;
      }
      page = result;
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.searchFilters.backfill, {
        table,
        cursor: page.continueCursor,
      });
    }
    return { patched, done: page.isDone };
  },
});
