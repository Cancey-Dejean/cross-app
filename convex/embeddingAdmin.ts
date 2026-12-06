/**
 * The only writers of the model registry, vectors and search settings. All are
 * internal. Jobs are in `embeddingJobs.ts` and backfills of a new model in
 * `embeddingMigration.ts`; activation, rollback and cleanup in
 * `embeddingCutover.ts`.
 */
import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import { getSearchConfig, register } from "./lib/embeddings/models";
import { writeEmbedding } from "./lib/embeddings/store";
import * as fields from "./lib/fields";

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
