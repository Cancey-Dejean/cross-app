/**
 * The only writers of the model registry, vectors and search settings. All are
 * internal. Jobs and model activation come in Phases 3 and 7.
 */
import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";
import { writeUnique } from "./lib/upsert";

/**
 * Registers a model configuration as `building`. A configuration is immutable:
 * registering it again returns the existing record unchanged.
 */
export const registerModel = internalMutation({
  args: { ...fields.embeddingModelIdentity, routingKey: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("embeddingModels")
      .withIndex("by_identity", (q) =>
        q
          .eq("provider", args.provider)
          .eq("model", args.model)
          .eq("dimensions", args.dimensions)
          .eq("revision", args.revision)
          .eq("preprocessingVersion", args.preprocessingVersion),
      )
      .unique();
    if (existing) {
      if (existing.routingKey !== args.routingKey) {
        throw new Error("A model configuration's routing key cannot change");
      }
      return existing._id;
    }
    return await ctx.db.insert("embeddingModels", {
      ...args,
      status: "building",
    });
  },
});

export const upsertEmbedding1536 = internalMutation({
  args: fields.embedding,
  handler: async (ctx, args) => {
    const model = await requireDoc(ctx, args.modelConfigId);
    if (model.dimensions !== fields.EMBEDDING_DIMENSIONS) {
      throw new Error(
        `Model has ${model.dimensions} dimensions, not ${fields.EMBEDDING_DIMENSIONS}`,
      );
    }
    if (
      args.vector.length !== fields.EMBEDDING_DIMENSIONS ||
      !args.vector.every(Number.isFinite)
    ) {
      throw new Error(
        `Vector must hold ${fields.EMBEDDING_DIMENSIONS} finite numbers`,
      );
    }
    const passage = await requireDoc(ctx, args.passageId);
    if (passage.contentHash !== args.contentHash) {
      throw new Error("Vector was made from out-of-date passage content");
    }
    const existing = await ctx.db
      .query("embeddings_1536")
      .withIndex("by_passage_and_model", (q) =>
        q
          .eq("passageId", args.passageId)
          .eq("modelConfigId", args.modelConfigId),
      )
      .unique();
    return await writeUnique(ctx, "embeddings_1536", existing, args);
  },
});

/** Creates the single settings record if it is missing. It activates nothing. */
export const ensureSearchConfig = internalMutation({
  args: { rankingConfigVersion: v.string() },
  handler: async (ctx, { rankingConfigVersion }) => {
    const existing = await ctx.db
      .query("searchConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
    return (
      existing?._id ??
      (await ctx.db.insert("searchConfig", {
        key: "default",
        rankingConfigVersion,
      }))
    );
  },
});
