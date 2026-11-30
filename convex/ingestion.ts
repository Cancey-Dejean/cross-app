import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import { importChapter } from "./lib/importChapter";

/** Imports one retrieved chapter. Used for fixtures and by the full import. */
export const chapter = internalMutation({
  args: {
    translationCode: v.string(),
    payload: v.string(),
    sourceUrl: v.string(),
    retrievedAt: v.number(),
  },
  handler: (ctx, args) => importChapter(ctx, args),
});
