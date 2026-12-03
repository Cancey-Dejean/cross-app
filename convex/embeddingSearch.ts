/**
 * Internal reads for vector search: the active model, and the passages behind
 * vector results. Searches go through `nearestPassages` in
 * `lib/embeddings/registry.ts`, which always names one model.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalQuery } from "./_generated/server";
import { nearestPassages, type VectorHit } from "./lib/embeddings/registry";

/**
 * The model search should use now, or `null` before one is activated. Read it
 * once per request and keep using that model for the whole request.
 */
export const activeModel = internalQuery({
  args: {},
  handler: async (ctx) => {
    const config = await ctx.db
      .query("searchConfig")
      .withIndex("by_key", (q) => q.eq("key", "default"))
      .unique();
    if (!config?.activeModelConfigId) return null;
    const model = await ctx.db.get(config.activeModelConfigId);
    if (model?.status !== "ready") {
      throw new Error("The active model is missing or not ready");
    }
    return model;
  },
});

export const model = internalQuery({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }) => {
    const model = await ctx.db.get(modelConfigId);
    if (!model) throw new Error(`Model ${modelConfigId} does not exist`);
    return model;
  },
});

/**
 * Turns vector results into passages, keeping the order. A result that does
 * not belong to the model searched is dropped, as a second guard.
 */
export const hits = internalQuery({
  args: {
    modelConfigId: v.id("embeddingModels"),
    results: v.array(v.object({ _id: v.id("embeddings_1536"), _score: v.number() })),
  },
  handler: async (ctx, { modelConfigId, results }) => {
    const rows = await Promise.all(results.map((result) => ctx.db.get(result._id)));
    return results.flatMap((result, i) => {
      const row = rows[i];
      return row?.modelConfigId === modelConfigId
        ? [{ embeddingId: result._id, passageId: row.passageId, score: result._score }]
        : [];
    });
  },
});

/**
 * Vector search for one named model, for checks and evaluation. Search itself
 * calls `nearestPassages` inside its own action.
 */
export const nearest = internalAction({
  args: {
    modelConfigId: v.id("embeddingModels"),
    vector: v.array(v.float64()),
    limit: v.number(),
  },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, { modelConfigId, vector, limit }): Promise<VectorHit[]> => {
    const model: Doc<"embeddingModels"> = await ctx.runQuery(
      internal.embeddingSearch.model,
      { modelConfigId },
    );
    return await nearestPassages(ctx, model, vector, limit);
  },
});
