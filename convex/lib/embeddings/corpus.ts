/**
 * Walking a translation's passages in key order, and telling whether a passage
 * already has a current vector for a model. Shared by jobs and coverage.
 */
import type { Doc, Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";

export type VectorState = "current" | "stale" | "missing";

/** The next passages after `cursor`, in key order. */
export function passagesAfter(
  ctx: QueryCtx,
  translationId: Id<"translations">,
  cursor: string | undefined,
  size: number,
) {
  return ctx.db
    .query("passages")
    .withIndex("by_translation_and_key", (q) => {
      const translation = q.eq("translationId", translationId);
      return cursor === undefined ? translation : translation.gt("key", cursor);
    })
    .take(size);
}

/** A vector is current when it was made from the passage's present text. */
export async function vectorState(
  ctx: QueryCtx,
  passage: Doc<"passages">,
  modelConfigId: Id<"embeddingModels">,
): Promise<VectorState> {
  const record = await ctx.db
    .query("embeddingRecords")
    .withIndex("by_passage_and_model", (q) =>
      q.eq("passageId", passage._id).eq("modelConfigId", modelConfigId),
    )
    .unique();
  if (!record) return "missing";
  return record.contentHash === passage.contentHash ? "current" : "stale";
}
