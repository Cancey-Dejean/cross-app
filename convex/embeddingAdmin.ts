/**
 * The only writers of the model registry, vectors and search settings. All are
 * internal. Jobs come in P3.4; rollback and cleanup in Phase 7.
 */
import { v } from "convex/values";

import { internalMutation, type MutationCtx } from "./_generated/server";
import { findAllowedModel } from "./lib/embeddings/factory";
import { requireAllowedModel } from "./lib/embeddings/registry";
import { writeEmbedding } from "./lib/embeddings/store";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";

/**
 * Registers an allowlisted model configuration as `building`. The routing key
 * comes from the allowlist. A configuration is immutable: registering it again
 * returns the existing record unchanged.
 */
export const registerModel = internalMutation({
  args: fields.embeddingModelIdentity,
  handler: async (ctx, args) => {
    const allowed = findAllowedModel(args);
    if (!allowed) {
      throw new Error(`Model configuration ${args.provider}/${args.model} is not allowlisted`);
    }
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
      if (existing.routingKey !== allowed.routingKey) {
        throw new Error("A model configuration's routing key cannot change");
      }
      return existing._id;
    }
    return await ctx.db.insert("embeddingModels", {
      ...args,
      routingKey: allowed.routingKey,
      status: "building",
    });
  },
});

export const upsertEmbedding1536 = internalMutation({
  args: fields.embeddingInput,
  handler: writeEmbedding,
});

async function getSearchConfig(ctx: MutationCtx) {
  return await ctx.db
    .query("searchConfig")
    .withIndex("by_key", (q) => q.eq("key", "default"))
    .unique();
}

/** Creates the single settings record if it is missing. It activates nothing. */
export const ensureSearchConfig = internalMutation({
  args: { rankingConfigVersion: v.string() },
  handler: async (ctx, { rankingConfigVersion }) => {
    const existing = await getSearchConfig(ctx);
    return (
      existing?._id ??
      (await ctx.db.insert("searchConfig", {
        key: "default",
        rankingConfigVersion,
      }))
    );
  },
});

/**
 * Makes a `ready` model the one search uses, and keeps the model it replaces
 * for rollback. Activating the active model changes nothing.
 */
export const activateModel = internalMutation({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }) => {
    const model = await requireDoc(ctx, modelConfigId);
    requireAllowedModel(model);
    if (model.status !== "ready") {
      throw new Error(`Model ${model._id} is ${model.status}, not ready`);
    }
    const config = await getSearchConfig(ctx);
    if (!config) throw new Error("Search settings do not exist yet");
    if (config.activeModelConfigId === modelConfigId) return;
    await ctx.db.patch(config._id, {
      activeModelConfigId: modelConfigId,
      previousModelConfigId: config.activeModelConfigId,
    });
  },
});
