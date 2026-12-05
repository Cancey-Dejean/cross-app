/**
 * Registering a model configuration and reading the search settings, shared by
 * `embeddingAdmin.ts` and `embeddingMigration.ts`.
 */
import type { MutationCtx, QueryCtx } from "../../_generated/server";
import { findAllowedModel } from "./factory";
import type { ModelIdentity } from "./types";

/**
 * Registers an allowlisted model configuration as `building`, or returns the
 * one already registered, unchanged. The routing key comes from the allowlist.
 */
export async function register(ctx: MutationCtx, args: ModelIdentity) {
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
    provider: args.provider,
    model: args.model,
    dimensions: args.dimensions,
    revision: args.revision,
    preprocessingVersion: args.preprocessingVersion,
    routingKey: allowed.routingKey,
    status: "building",
  });
}

/** The single settings record, or `null` before it is created. */
export async function getSearchConfig(ctx: QueryCtx) {
  return await ctx.db
    .query("searchConfig")
    .withIndex("by_key", (q) => q.eq("key", "default"))
    .unique();
}
