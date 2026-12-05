/**
 * Backfilling a new model while the active one serves search (plan section 10,
 * steps 1 to 3; ADR 0013).
 *
 * `startBackfill` registers an allowlisted target as `building` and starts an
 * embedding job over everything search reads. Search keeps reading the active
 * model the whole time: it pins one model per request and filters every vector
 * search on it, so the target's vectors are never compared with a query until
 * the target is activated (P7.3). Checks and the quality gate come in P7.2.
 * Real provider calls cost money: a backfill on the cloud needs the owner's
 * approval.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { type Coverage, measureCoverage, searchCorpus } from "./lib/embeddings/coverage";
import { startJob } from "./lib/embeddings/jobs";
import { getSearchConfig, register } from "./lib/embeddings/models";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";

/**
 * Registers the target, or finds it, and refuses one that cannot be built
 * beside the active model.
 */
export const prepareTarget = internalMutation({
  args: fields.embeddingModelIdentity,
  handler: async (ctx, identity) => {
    const targetId = await register(ctx, identity);
    const target = await requireDoc(ctx, targetId);
    if (target.status === "retired") throw new Error(`Model ${target._id} is retired`);
    const config = await getSearchConfig(ctx);
    if (config?.activeModelConfigId === target._id) {
      throw new Error(`Model ${target._id} already serves search; a backfill builds another`);
    }
    return { targetId, activeId: config?.activeModelConfigId ?? null };
  },
});

export type Backfill = {
  modelConfigId: Id<"embeddingModels">;
  /** The model search uses meanwhile, or `null` before one is activated. */
  activeModelConfigId: Id<"embeddingModels"> | null;
  jobId: Id<"embeddingJobs">;
  /** The target's coverage when the job started. */
  coverage: Coverage;
};

/**
 * Starts giving the target model vectors for every passage search reads. It
 * becomes neither ready nor active. `maxVectors` pauses the job after that
 * many, to measure storage first; `embeddingJobs:resume` carries it on.
 */
export const startBackfill = internalAction({
  args: { ...fields.embeddingModelIdentity, maxVectors: v.optional(v.number()) },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, { maxVectors, ...identity }): Promise<Backfill> => {
    const { targetId, activeId } = await ctx.runMutation(
      internal.embeddingMigration.prepareTarget,
      identity,
    );
    const { jobId, coverage } = await startJob(ctx, {
      ...searchCorpus(targetId),
      ...(maxVectors === undefined ? {} : { maxVectors }),
    });
    return { modelConfigId: targetId, activeModelConfigId: activeId, jobId, coverage };
  },
});

export const progress = internalQuery({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }) => {
    const model = await requireDoc(ctx, modelConfigId);
    const config = await getSearchConfig(ctx);
    const jobs = await ctx.db
      .query("embeddingJobs")
      .withIndex("by_model", (q) => q.eq("modelConfigId", modelConfigId))
      .collect();
    return {
      model,
      active: config?.activeModelConfigId === modelConfigId,
      jobs: jobs.map(
        ({ _id, status, total, processed, failed, attempts, tokens, errorSummary }) => ({
          jobId: _id,
          status,
          total,
          processed,
          failed,
          attempts,
          tokens,
          ...(errorSummary === undefined ? {} : { errorSummary }),
        }),
      ),
    };
  },
});

export type BackfillStatus = {
  model: Doc<"embeddingModels">;
  /** Whether search uses this model now. */
  active: boolean;
  /** Its jobs, oldest first. */
  jobs: {
    jobId: Id<"embeddingJobs">;
    status: Doc<"embeddingJobs">["status"];
    total: number;
    processed: number;
    failed: number;
    attempts: number;
    tokens: number;
    errorSummary?: string;
  }[];
  /** Over everything search reads. */
  coverage: Coverage;
};

/** A model's jobs and its coverage of search's corpus, for the command line. */
export const status = internalAction({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }): Promise<BackfillStatus> => {
    const found: Omit<BackfillStatus, "coverage"> = await ctx.runQuery(
      internal.embeddingMigration.progress,
      { modelConfigId },
    );
    return { ...found, coverage: await measureCoverage(ctx, searchCorpus(modelConfigId)) };
  },
});
