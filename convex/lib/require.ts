import type { Doc, Id, TableNames } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** Returns the referenced document, or fails the whole transaction or query. */
export async function requireDoc<Table extends TableNames>(
  ctx: QueryCtx,
  id: Id<Table>,
): Promise<Doc<Table>> {
  const doc = await ctx.db.get(id);
  if (!doc) throw new Error(`Referenced record does not exist: ${id}`);
  return doc;
}
