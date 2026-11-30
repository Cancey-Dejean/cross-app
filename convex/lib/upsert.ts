/**
 * Convex indexes are not unique constraints. A mutation is one transaction, so
 * looking a key up and then writing it in the same mutation keeps it unique.
 *
 * Callers look the record up with `.unique()`, which throws if the key already
 * has more than one record.
 */
import type { WithoutSystemFields } from "convex/server";

import type { Doc, TableNames } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export async function writeUnique<Table extends TableNames>(
  ctx: MutationCtx,
  table: Table,
  existing: Doc<Table> | null,
  value: WithoutSystemFields<Doc<Table>>,
) {
  if (existing) {
    // Replace, so an optional field the source dropped is removed too.
    // TypeScript can't match the two helper types while `Table` is generic.
    await ctx.db.replace(existing._id, value as never);
    return existing._id;
  }
  return await ctx.db.insert(table, value);
}
