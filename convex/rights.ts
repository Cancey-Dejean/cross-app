/**
 * Applies the owner's license decisions (docs/decisions/0005). Internal: run it
 * with `convex run`, never from the app.
 */
import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import { requireApproved } from "./lib/ingest/allowlist";
import { requireDoc } from "./lib/require";
import { upsertTranslation } from "./lib/writers";

/** Registers an approved translation and enables it. Safe to run again. */
export const approve = internalMutation({
  args: { code: v.string(), reviewedBy: v.string() },
  handler: async (ctx, { code, reviewedBy }) => {
    const { decision, ...metadata } = requireApproved(code);
    if (!reviewedBy.trim()) throw new Error("Name who made the decision");
    const id = await upsertTranslation(ctx, metadata);
    const current = await requireDoc(ctx, id);
    if (current.enabled && current.rightsReview.status === "approved") return id;
    await ctx.db.patch(id, {
      enabled: true,
      rightsReview: {
        status: decision,
        reviewedBy,
        reviewedAt: Date.now(),
        notes: "docs/decisions/0005-source-allowlist.md",
      },
    });
    return id;
  },
});

/** Hides a translation. Works for any stored code, approved or not. */
export const disable = internalMutation({
  args: { code: v.string(), reviewedBy: v.string(), notes: v.string() },
  handler: async (ctx, { code, reviewedBy, notes }) => {
    const row = await ctx.db
      .query("translations")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    if (!row) throw new Error(`No translation "${code}" is stored`);
    await ctx.db.patch(row._id, {
      enabled: false,
      rightsReview: {
        status: "rejected",
        reviewedBy,
        reviewedAt: Date.now(),
        notes,
      },
    });
  },
});
