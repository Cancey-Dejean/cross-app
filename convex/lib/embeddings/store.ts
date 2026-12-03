/**
 * The only code that writes or deletes stored vectors. Each vector has a small
 * `embeddingRecords` row with the same passage, model and hash, written and
 * deleted with it, so coverage checks can skip reading the vectors.
 */
import type { ObjectType } from "convex/values";

import type { Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import type * as fields from "../fields";
import { bookOfPassage } from "../passages/book";
import { requireDoc } from "../require";
import { writeUnique } from "../upsert";
import { requireAllowedModel, vectorScopes } from "./registry";
import { assertVector } from "./vectors";

export async function writeEmbedding(
  ctx: MutationCtx,
  args: ObjectType<typeof fields.embeddingInput>,
) {
  const model = await requireDoc(ctx, args.modelConfigId);
  if (requireAllowedModel(model).routingKey !== "embeddings_1536") {
    throw new Error(`Model ${model._id} does not store vectors in embeddings_1536`);
  }
  if (model.status === "retired") {
    throw new Error(`Model ${model._id} is retired`);
  }
  assertVector(args.vector, model.dimensions);
  const passage = await requireDoc(ctx, args.passageId);
  if (passage.contentHash !== args.contentHash) {
    throw new Error("Vector was made from out-of-date passage content");
  }
  const existing = await ctx.db
    .query("embeddings_1536")
    .withIndex("by_passage_and_model", (q) =>
      q.eq("passageId", args.passageId).eq("modelConfigId", args.modelConfigId),
    )
    .unique();
  const scopes = vectorScopes(model._id, await bookOfPassage(ctx, passage));
  const id = await writeUnique(ctx, "embeddings_1536", existing, { ...args, ...scopes });
  const record = await ctx.db
    .query("embeddingRecords")
    .withIndex("by_passage_and_model", (q) =>
      q.eq("passageId", args.passageId).eq("modelConfigId", args.modelConfigId),
    )
    .unique();
  await writeUnique(ctx, "embeddingRecords", record, {
    passageId: args.passageId,
    modelConfigId: args.modelConfigId,
    contentHash: args.contentHash,
  });
  return id;
}

/** Deletes every vector made from a passage, for any model. */
export async function deleteEmbeddingsOf(ctx: MutationCtx, passageId: Id<"passages">) {
  for (const table of ["embeddings_1536", "embeddingRecords"] as const) {
    const rows = await ctx.db
      .query(table)
      .withIndex("by_passage_and_model", (q) => q.eq("passageId", passageId))
      .collect();
    for (const row of rows) await ctx.db.delete(row._id);
  }
}
