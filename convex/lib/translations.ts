/**
 * Stored translation records: the approved ones writers need, and the ones
 * readers may see.
 */
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { approvedTranslations, requireApproved } from "./ingest/allowlist";

/**
 * The allowlist entry and stored record of a translation whose approval has
 * been recorded (`rights:approve`), or an error.
 */
export async function requireRecordedApproval(ctx: QueryCtx, code: string) {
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

function isReadable(translation: Doc<"translations">) {
  return (
    translation.enabled &&
    translation.rightsReview.status === "approved" &&
    approvedTranslations.some((entry) => entry.code === translation.code)
  );
}

/**
 * Translations shown to readers, in allowlist order: enabled, approved, and
 * still on the allowlist.
 */
export async function readableTranslations(ctx: QueryCtx) {
  const rows = await Promise.all(
    approvedTranslations.map((entry) =>
      ctx.db
        .query("translations")
        .withIndex("by_code", (q) => q.eq("code", entry.code))
        .unique(),
    ),
  );
  return rows.filter((row) => row !== null && isReadable(row)) as Doc<"translations">[];
}
