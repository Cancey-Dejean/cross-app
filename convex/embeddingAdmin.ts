/**
 * The only writers of the model registry, vectors and search settings. All are
 * internal. Jobs are in `embeddingJobs.ts` and backfills of a new model in
 * `embeddingMigration.ts`; rollback and cleanup come in P7.3.
 */
import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import { getSearchConfig, register } from "./lib/embeddings/models";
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
  handler: (ctx, args) => register(ctx, args),
});

export const upsertEmbedding1536 = internalMutation({
  args: fields.embeddingInput,
  handler: writeEmbedding,
});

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
