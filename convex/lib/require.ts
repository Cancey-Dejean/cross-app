import type { Doc, Id, TableNames } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/** Returns the referenced document, or fails the whole transaction. */
export async function requireDoc<Table extends TableNames>(
  ctx: MutationCtx,
  id: Id<Table>,
): Promise<Doc<Table>> {
  const doc = await ctx.db.get(id);
  if (!doc) throw new Error(`Referenced record does not exist: ${id}`);
  return doc;
}
