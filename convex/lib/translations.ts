/** The stored record of an approved translation, for writers that need one. */
import type { MutationCtx } from "../_generated/server";
import { requireApproved } from "./ingest/allowlist";

/**
 * The allowlist entry and stored record of a translation whose approval has
 * been recorded (`rights:approve`), or an error.
 */
export async function requireRecordedApproval(ctx: MutationCtx, code: string) {
  const approved = requireApproved(code);
  const translation = await ctx.db
    .query("translations")
    .withIndex("by_code", (q) => q.eq("code", approved.code))
    .unique();
  if (!translation?.enabled || translation.rightsReview.status !== "approved") {
    throw new Error(
      `Translation "${approved.code}" has no recorded approval; run rights:approve`,
    );
  }
  return { approved, translation };
}
