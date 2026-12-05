/**
 * The embeddings dashboard's actions (plan section 10; ADR 0014): start a
 * backfill, pause and resume a job, validate, activate, roll back, retire and
 * clean up. Public so that the signed-in page can call them, but each checks
 * that the caller is an administrator, then calls the same internal function
 * the command line uses (ADR 0013), with all of its checks. Nothing here
 * decides more than those functions do.
 *
 * Starting a backfill, resuming a job and validating send requests to OpenAI,
 * which cost money; activating, rolling back and cleaning up change what
 * search serves or delete vectors. The page asks for a confirmation before
 * each.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import { action, mutation } from "./_generated/server";
import type { Backfill, Validation } from "./embeddingMigration";
import type { Cutover } from "./embeddingCutover";
import { asAdmin } from "./lib/admin";
import * as fields from "./lib/fields";
import { committedQuerySet } from "./lib/search/querySet";

const modelId = v.id("embeddingModels");
const jobId = v.id("embeddingJobs");

/**
 * Registers an allowlisted model as `building`, or finds it, and starts a job
 * over everything search reads; run again, it catches up on changed passages.
 * `maxVectors` pauses the job after that many, for a measured trial.
 */
export const startBackfill = action({
  args: { ...fields.embeddingModelIdentity, maxVectors: v.optional(v.number()) },
  handler: (ctx, args): Promise<Backfill> =>
    asAdmin(ctx, () => ctx.runAction(internal.embeddingMigration.startBackfill, args)),
});

/** Stops a running job after the step in progress. */
export const pauseJob = mutation({
  args: { jobId },
  handler: (ctx, args): Promise<null> =>
    asAdmin(ctx, () => ctx.runMutation(internal.embeddingJobs.pause, args)),
});

/**
 * Carries on a paused or failed job from its last checkpoint. `maxVectors`
 * sets a new limit on the job's total; `null` removes the limit.
 */
export const resumeJob = mutation({
  args: { jobId, maxVectors: v.optional(v.union(v.number(), v.null())) },
  handler: (ctx, args): Promise<null> =>
    asAdmin(ctx, () => ctx.runMutation(internal.embeddingJobs.resume, args)),
});

/**
 * Validates a model on the committed query set, the one bundled with these
 * functions, and marks it `ready` when every gate passes. The report comes
 * back to the page; unlike `scripts/validate-model.mjs`, nothing is saved in
 * `evaluation/reports/`.
 */
export const validate = action({
  args: { modelConfigId: modelId },
  handler: (ctx, { modelConfigId }): Promise<Validation> =>
    asAdmin(ctx, () =>
      ctx.runAction(internal.embeddingMigration.validate, {
        modelConfigId,
        ...committedQuerySet(),
      }),
    ),
});

/** Checks a `ready` model's coverage again, then makes it serve search. */
export const activate = action({
  args: { modelConfigId: modelId },
  handler: (ctx, args): Promise<Cutover> =>
    asAdmin(ctx, () => ctx.runAction(internal.embeddingCutover.activate, args)),
});

/** Switches search back to the rollback target. */
export const rollback = action({
  args: { allowIncomplete: v.optional(v.boolean()) },
  handler: (ctx, args): Promise<Cutover> =>
    asAdmin(ctx, () => ctx.runAction(internal.embeddingCutover.rollback, args)),
});

/** Marks a model `retired`. Deletes nothing. */
export const retire = mutation({
  args: { modelConfigId: modelId, endRollback: v.optional(v.boolean()) },
  handler: (ctx, args): Promise<null> =>
    asAdmin(ctx, () => ctx.runMutation(internal.embeddingCutover.retire, args)),
});

/**
 * Deletes a retired model's vectors, a batch now and the rest in the
 * background. Cannot be undone.
 */
export const cleanup = mutation({
  args: { modelConfigId: modelId },
  handler: (ctx, args): Promise<{ vectors: number; records: number; more: boolean }> =>
    asAdmin(ctx, () => ctx.runMutation(internal.embeddingCutover.cleanup, args)),
});
