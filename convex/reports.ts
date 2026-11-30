/** Internal checks to run after an import. */
import { paginationOptsValidator } from "convex/server";

import { internalQuery } from "./_generated/server";

/**
 * Canonical verses that not every stored translation covers. Matching numbers is
 * only a convention, so these need a person to look at them. Read page by page
 * until `isDone`; a full Bible is too large for one query.
 */
export const unmatchedVerses = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const translations = await ctx.db.query("translations").collect();
    const page = await ctx.db
      .query("verses")
      .withIndex("by_key")
      .paginate(paginationOpts);
    const unmatched = [];
    for (const verse of page.page) {
      const mappings = await ctx.db
        .query("verseMappings")
        .withIndex("by_verse_and_order", (q) => q.eq("verseId", verse._id))
        .collect();
      const covered = new Set<string>();
      for (const mapping of mappings) {
        const text = await ctx.db.get(mapping.verseTextId);
        if (text) covered.add(text.translationId);
      }
      const missingFrom = translations
        .filter((t) => !covered.has(t._id))
        .map((t) => t.code);
      if (missingFrom.length) unmatched.push({ key: verse.key, missingFrom });
    }
    return { unmatched, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});
