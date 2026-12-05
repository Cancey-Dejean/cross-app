/**
 * Activating a validated model, rolling back to the one it replaced, and
 * deleting an old model's vectors on purpose (plan section 10, steps 7 to 9;
 * ADR 0013).
 *
 * - `activate` checks the target's coverage again, then switches search to it
 *   in one transaction, keeping the model it replaces as the rollback target.
 * - `rollback` switches back to that model. It refuses when that model's
 *   coverage is no longer complete, unless `allowIncomplete` is passed (owner's
 *   choice, 2026-12-04).
 * - `retire`, then `cleanup`: two deliberate steps before any vector is
 *   deleted (owner's choice, 2026-12-04). A model that serves search cannot be
 *   retired, nor the rollback target unless `endRollback` is passed.
 *
 * Each search request reads the active model once and uses it throughout
 * (`search.ts`), so a request that started before a switch finishes on the
 * model it started with. There is no query cache to invalidate: search runs as
 * an action on every request, and nothing stores its results.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type ActionCtx,
  internalAction,
  internalMutation,
  internalQuery,
  type QueryCtx,
} from "./_generated/server";
import { type Coverage, measureCoverage, searchCorpus } from "./lib/embeddings/coverage";
import { coverageGate, type Gate } from "./lib/embeddings/gates";
import { getSearchConfig } from "./lib/embeddings/models";
import { requireAllowedModel } from "./lib/embeddings/registry";
import { requireDoc } from "./lib/require";

/** Vectors, and records, deleted per cleanup step. Each vector has 1,536 numbers. */
const CLEANUP_BATCH = 128;

const modelId = v.id("embeddingModels");
const activeOrNone = v.union(modelId, v.null());

async function requireNoJobRunning(ctx: QueryCtx, model: Doc<"embeddingModels">) {
  const jobs = await ctx.db
    .query("embeddingJobs")
    .withIndex("by_model", (q) => q.eq("modelConfigId", model._id))
    .collect();
  if (jobs.some((job) => job.status === "pending" || job.status === "running")) {
    throw new Error(`Model ${model._id} has a job running; wait for it to end`);
  }
}

/** A model search may switch to: allowlisted, `ready`, and not being embedded. */
async function requireSwitchable(ctx: QueryCtx, modelConfigId: Id<"embeddingModels">) {
  const model = await requireDoc(ctx, modelConfigId);
  requireAllowedModel(model);
  if (model.status !== "ready") {
    throw new Error(`Model ${model._id} is ${model.status}, not ready`);
  }
  await requireNoJobRunning(ctx, model);
  return model;
}

/**
 * The switch itself, which `activate` and `rollback` make after their checks.
 * It refuses if search changed models since they looked. The model replaced is
 * kept as the rollback target. Switching to the active model changes nothing.
 */
export const switchModel = internalMutation({
  args: { modelConfigId: modelId, expectedActiveModelConfigId: activeOrNone },
  handler: async (ctx, { modelConfigId, expectedActiveModelConfigId }) => {
    await requireSwitchable(ctx, modelConfigId);
    const config = await getSearchConfig(ctx);
    if (!config) throw new Error("Search settings do not exist yet");
    const active = config.activeModelConfigId ?? null;
    if (active !== expectedActiveModelConfigId) {
      throw new Error("Search changed models meanwhile; check again");
    }
    if (active === modelConfigId) return;
    await ctx.db.patch(config._id, {
      activeModelConfigId: modelConfigId,
      previousModelConfigId: active ?? undefined,
    });
  },
});

/** The model to activate and what search serves now. */
export const activationCandidate = internalQuery({
  args: { modelConfigId: modelId },
  handler: async (ctx, { modelConfigId }) => {
    const model = await requireSwitchable(ctx, modelConfigId);
    const config = await getSearchConfig(ctx);
    if (!config) throw new Error("Search settings do not exist yet");
    if (config.activeModelConfigId === model._id) {
      throw new Error(`Model ${model._id} already serves search`);
    }
    return { model, activeModelConfigId: config.activeModelConfigId ?? null };
  },
});

/** The model to roll back to, and the one search serves now. */
export const rollbackCandidate = internalQuery({
  args: {},
  handler: async (ctx) => {
    const config = await getSearchConfig(ctx);
    if (!config?.activeModelConfigId) throw new Error("No model serves search");
    if (!config.previousModelConfigId) {
      throw new Error("There is no previous model to roll back to");
    }
    const model = await requireSwitchable(ctx, config.previousModelConfigId);
    return { model, activeModelConfigId: config.activeModelConfigId };
  },
});

export type Cutover = {
  /** The model search was switched to, or would have been. */
  modelConfigId: Id<"embeddingModels">;
  /** What search served before: the model replaced, or `null` for keyword search. */
  replacedModelConfigId: Id<"embeddingModels"> | null;
  /** Whether search now uses `modelConfigId`. */
  switched: boolean;
  /** That model's coverage of everything search reads, just before the switch. */
  coverage: Coverage;
  gate: Gate;
};

/** Checks coverage, then switches unless it is incomplete and not allowed to be. */
async function cutOver(
  ctx: ActionCtx,
  model: Doc<"embeddingModels">,
  activeModelConfigId: Id<"embeddingModels"> | null,
  allowIncomplete: boolean,
): Promise<Cutover> {
  const coverage = await measureCoverage(ctx, searchCorpus(model._id));
  const gate = coverageGate(coverage);
  const switched = gate.passed || allowIncomplete;
  if (switched) {
    await ctx.runMutation(internal.embeddingCutover.switchModel, {
      modelConfigId: model._id,
      expectedActiveModelConfigId: activeModelConfigId,
    });
  }
  return {
    modelConfigId: model._id,
    replacedModelConfigId: activeModelConfigId,
    switched,
    coverage,
    gate,
  };
}

/**
 * Makes a validated model the one search uses. Its coverage is checked again
 * first, because passages may have changed since it was validated; if it is
 * incomplete, nothing changes and the result says what needs a vector.
 */
export const activate = internalAction({
  args: { modelConfigId: modelId },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, { modelConfigId }): Promise<Cutover> => {
    const { model, activeModelConfigId }: {
      model: Doc<"embeddingModels">;
      activeModelConfigId: Id<"embeddingModels"> | null;
    } = await ctx.runQuery(internal.embeddingCutover.activationCandidate, { modelConfigId });
    return await cutOver(ctx, model, activeModelConfigId, false);
  },
});

/**
 * Switches search back to the model the last activation replaced. The model
 * rolled back from becomes the rollback target, so this can be undone. With
 * incomplete coverage it refuses, unless `allowIncomplete` is passed: then
 * passages without a current vector are found by keyword search alone, and
 * the result lists a few of them for a catch-up.
 */
export const rollback = internalAction({
  args: { allowIncomplete: v.optional(v.boolean()) },
  handler: async (ctx, { allowIncomplete }): Promise<Cutover> => {
    const { model, activeModelConfigId }: {
      model: Doc<"embeddingModels">;
      activeModelConfigId: Id<"embeddingModels">;
    } = await ctx.runQuery(internal.embeddingCutover.rollbackCandidate, {});
    return await cutOver(ctx, model, activeModelConfigId, allowIncomplete ?? false);
  },
});

/**
 * Marks a model `retired`, after which it gets no new vectors and cannot be
 * activated again. Refuses the model that serves search, and the rollback
 * target unless `endRollback` is passed, which gives up rolling back to it.
 * Retiring deletes nothing: `cleanup` does.
 */
export const retire = internalMutation({
  args: { modelConfigId: modelId, endRollback: v.optional(v.boolean()) },
  handler: async (ctx, { modelConfigId, endRollback }) => {
    const model = await requireDoc(ctx, modelConfigId);
    if (model.status === "retired") return;
    const config = await getSearchConfig(ctx);
    if (config?.activeModelConfigId === model._id) {
      throw new Error(`Model ${model._id} serves search; activate another first`);
    }
    const isRollbackTarget = config?.previousModelConfigId === model._id;
    if (isRollbackTarget && !endRollback) {
      throw new Error(
        `Model ${model._id} is the rollback target; pass endRollback to give that up`,
      );
    }
    await requireNoJobRunning(ctx, model);
    if (config && isRollbackTarget) {
      await ctx.db.patch(config._id, { previousModelConfigId: undefined });
    }
    await ctx.db.patch(model._id, { status: "retired" });
  },
});

/**
 * Deletes a retired model's vectors and their records, one batch per
 * transaction, scheduling the next batch until none are left. Running it
 * again carries on where it stopped. The model's record and its jobs stay, as
 * history.
 */
export const cleanup = internalMutation({
  args: { modelConfigId: modelId },
  handler: async (ctx, { modelConfigId }) => {
    const model = await requireDoc(ctx, modelConfigId);
    if (model.status !== "retired") {
      throw new Error(`Model ${model._id} is ${model.status}; retire it first`);
    }
    if (model.routingKey !== "embeddings_1536") {
      throw new Error(`Model ${model._id} does not store vectors in embeddings_1536`);
    }
    const vectors = await ctx.db
      .query("embeddings_1536")
      .withIndex("by_model", (q) => q.eq("modelConfigId", model._id))
      .take(CLEANUP_BATCH);
    for (const row of vectors) await ctx.db.delete(row._id);
    const records = await ctx.db
      .query("embeddingRecords")
      .withIndex("by_model", (q) => q.eq("modelConfigId", model._id))
      .take(CLEANUP_BATCH);
    for (const row of records) await ctx.db.delete(row._id);
    const more = vectors.length === CLEANUP_BATCH || records.length === CLEANUP_BATCH;
    if (more) {
      await ctx.scheduler.runAfter(0, internal.embeddingCutover.cleanup, {
        modelConfigId: model._id,
      });
    }
    return { vectors: vectors.length, records: records.length, more };
  },
});
