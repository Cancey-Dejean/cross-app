/**
 * Resumable embedding jobs: give one translation's passages vectors from one
 * model, a batch per step, with a checkpoint after each.
 *
 * Each step reads the next passages after the cursor, skips those that already
 * have a current vector, sends the rest to the provider in one request (with
 * retries), then writes the vectors and moves the cursor in one mutation. A
 * step that fails after its retries marks the job `failed`; `resume` carries on
 * from the last checkpoint. Real provider calls cost money: starting a job
 * against the cloud needs the owner's approval.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { passagesAfter, vectorState } from "./lib/embeddings/corpus";
import { type Coverage, measureCoverage, scope } from "./lib/embeddings/coverage";
import { createProvider } from "./lib/embeddings/factory";
import { documentText } from "./lib/embeddings/preprocess";
import { requireAllowedModel } from "./lib/embeddings/registry";
import { writeEmbedding } from "./lib/embeddings/store";
import type { ModelIdentity } from "./lib/embeddings/types";
import { requireDoc } from "./lib/require";
import { withRetry } from "./lib/retry";
import { requireRecordedApproval } from "./lib/translations";

/** Passages read per step. Those needing a vector go in one request. */
const BATCH_SIZE = 64;
/** Longest error text kept on a job. */
const ERROR_LENGTH = 500;

type Batch = {
  /** The checkpoint this batch starts from. */
  cursor?: string;
  /** The checkpoint once this batch is written. */
  next?: string;
  /** No passages are left after this batch. */
  done: boolean;
  model: ModelIdentity;
  passages: { passageId: Id<"passages">; text: string; contentHash: string }[];
};

/**
 * Checks coverage, then starts a job for the passages without a current vector.
 * `maxVectors` pauses it after that many, for a measured trial batch.
 */
export const start = internalAction({
  args: { ...scope, maxVectors: v.optional(v.number()) },
  handler: async (ctx, args): Promise<{ jobId: Id<"embeddingJobs">; coverage: Coverage }> => {
    const { modelConfigId, translationCode, kinds } = args;
    const coverage = await measureCoverage(ctx, { modelConfigId, translationCode, kinds });
    const jobId: Id<"embeddingJobs"> = await ctx.runMutation(internal.embeddingJobs.create, {
      ...args,
      total: coverage.stale + coverage.missing,
    });
    return { jobId, coverage };
  },
});

export const create = internalMutation({
  args: { ...scope, maxVectors: v.optional(v.number()), total: v.number() },
  handler: async (ctx, args) => {
    const model = await requireDoc(ctx, args.modelConfigId);
    requireAllowedModel(model);
    if (model.status === "retired") throw new Error(`Model ${model._id} is retired`);
    const { translation } = await requireRecordedApproval(ctx, args.translationCode);
    if (!args.kinds.length) throw new Error("Name at least one passage kind");
    if (args.maxVectors !== undefined && !(Number.isInteger(args.maxVectors) && args.maxVectors > 0)) {
      throw new Error("maxVectors must be a positive whole number");
    }
    const jobs = await ctx.db
      .query("embeddingJobs")
      .withIndex("by_model", (q) => q.eq("modelConfigId", model._id))
      .collect();
    const open = jobs.find(
      (job) =>
        job.translationId === translation._id &&
        (job.status === "running" || job.status === "paused"),
    );
    if (open) throw new Error(`Job ${open._id} is ${open.status}; resume or finish it first`);

    const now = Date.now();
    const jobId = await ctx.db.insert("embeddingJobs", {
      modelConfigId: model._id,
      translationId: translation._id,
      kinds: [...new Set(args.kinds)],
      status: "running",
      total: args.total,
      processed: 0,
      failed: 0,
      attempts: 1,
      tokens: 0,
      ...(args.maxVectors === undefined ? {} : { maxVectors: args.maxVectors }),
      startedAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.embeddingJobs.step, { jobId });
    return jobId;
  },
});

/** The next batch of a running job, or `null` if it is not running. */
export const nextBatch = internalQuery({
  args: { jobId: v.id("embeddingJobs") },
  handler: async (ctx, { jobId }): Promise<Batch | null> => {
    const job = await ctx.db.get(jobId);
    if (job?.status !== "running") return null;
    const model = await ctx.db.get(job.modelConfigId);
    if (!model) throw new Error(`Model ${job.modelConfigId} does not exist`);
    const room =
      job.maxVectors === undefined
        ? BATCH_SIZE
        : Math.max(0, Math.min(BATCH_SIZE, job.maxVectors - job.processed));

    const rows = await passagesAfter(ctx, job.translationId, job.cursor, BATCH_SIZE);
    const passages: Batch["passages"] = [];
    let next = job.cursor;
    let stopped = false;
    for (const passage of rows) {
      const needed =
        job.kinds.includes(passage.kind) &&
        (await vectorState(ctx, passage, model._id)) !== "current";
      if (needed && passages.length === room) {
        stopped = true;
        break;
      }
      if (needed) {
        passages.push({
          passageId: passage._id,
          text: documentText(model, passage.searchText),
          contentHash: passage.contentHash,
        });
      }
      next = passage.key;
    }
    return {
      cursor: job.cursor,
      next,
      done: !stopped && rows.length < BATCH_SIZE,
      model: {
        provider: model.provider,
        model: model.model,
        dimensions: model.dimensions,
        revision: model.revision,
        preprocessingVersion: model.preprocessingVersion,
      },
      passages,
    };
  },
});

export const step = internalAction({
  args: { jobId: v.id("embeddingJobs") },
  // Typed by hand: this file's own functions are in the generated `internal`.
  handler: async (ctx, { jobId }): Promise<null> => {
    const batch: Batch | null = await ctx.runQuery(internal.embeddingJobs.nextBatch, {
      jobId,
    });
    if (!batch) return null;
    try {
      let vectors: number[][] = [];
      let tokens = 0;
      if (batch.passages.length) {
        const provider = createProvider(batch.model);
        const embedded = await withRetry(() =>
          provider.embedDocuments(batch.passages.map((p) => p.text)),
        );
        vectors = embedded.vectors;
        tokens = embedded.tokens;
      }
      await ctx.runMutation(internal.embeddingJobs.checkpoint, {
        jobId,
        cursor: batch.cursor,
        next: batch.next,
        done: batch.done,
        tokens,
        vectors: batch.passages.map((passage, i) => ({
          passageId: passage.passageId,
          contentHash: passage.contentHash,
          vector: vectors[i],
        })),
      });
    } catch (error) {
      await ctx.runMutation(internal.embeddingJobs.recordFailure, {
        jobId,
        cursor: batch.cursor,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return null;
  },
});

/**
 * Writes a batch's vectors and moves the cursor. Does nothing if another step
 * already moved it. A passage whose text changed while it was being embedded is
 * left without a vector; coverage shows it, and the next job redoes it.
 */
export const checkpoint = internalMutation({
  args: {
    jobId: v.id("embeddingJobs"),
    cursor: v.optional(v.string()),
    next: v.optional(v.string()),
    done: v.boolean(),
    tokens: v.number(),
    vectors: v.array(
      v.object({
        passageId: v.id("passages"),
        contentHash: v.string(),
        vector: v.array(v.float64()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const job = await requireDoc(ctx, args.jobId);
    const live = job.status === "running" || job.status === "paused";
    if (!live || job.cursor !== args.cursor) return;

    let written = 0;
    for (const { passageId, contentHash, vector } of args.vectors) {
      const passage = await ctx.db.get(passageId);
      if (passage?.contentHash !== contentHash) continue;
      await writeEmbedding(ctx, {
        passageId,
        modelConfigId: job.modelConfigId,
        contentHash,
        vector,
      });
      written++;
    }

    const processed = job.processed + written;
    const limitReached = job.maxVectors !== undefined && processed >= job.maxVectors;
    const status = args.done
      ? "completed"
      : job.status === "paused" || limitReached
        ? "paused"
        : "running";
    const now = Date.now();
    await ctx.db.patch(job._id, {
      cursor: args.next,
      processed,
      tokens: job.tokens + args.tokens,
      status,
      updatedAt: now,
      ...(status === "completed" ? { completedAt: now } : {}),
    });
    if (status === "running") {
      await ctx.scheduler.runAfter(0, internal.embeddingJobs.step, { jobId: job._id });
    }
  },
});

export const recordFailure = internalMutation({
  args: {
    jobId: v.id("embeddingJobs"),
    cursor: v.optional(v.string()),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const job = await requireDoc(ctx, args.jobId);
    if (job.status !== "running" || job.cursor !== args.cursor) return;
    await ctx.db.patch(job._id, {
      status: "failed",
      failed: job.failed + 1,
      errorSummary: args.error.slice(0, ERROR_LENGTH),
      updatedAt: Date.now(),
    });
  },
});

/** Stops a running job after the step in progress. */
export const pause = internalMutation({
  args: { jobId: v.id("embeddingJobs") },
  handler: async (ctx, { jobId }) => {
    const job = await requireDoc(ctx, jobId);
    if (job.status !== "running") throw new Error(`Job ${job._id} is ${job.status}`);
    await ctx.db.patch(job._id, { status: "paused", updatedAt: Date.now() });
  },
});

/**
 * Carries on a paused or failed job from its last checkpoint. `maxVectors`
 * sets a new limit on the job's total; `null` removes the limit.
 */
export const resume = internalMutation({
  args: {
    jobId: v.id("embeddingJobs"),
    maxVectors: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, { jobId, maxVectors }) => {
    const job = await requireDoc(ctx, jobId);
    if (job.status !== "paused" && job.status !== "failed") {
      throw new Error(`Job ${job._id} is ${job.status}`);
    }
    const model = await requireDoc(ctx, job.modelConfigId);
    requireAllowedModel(model);
    if (model.status === "retired") throw new Error(`Model ${model._id} is retired`);
    const limit = maxVectors === undefined ? job.maxVectors : (maxVectors ?? undefined);
    if (limit !== undefined && job.processed >= limit) {
      throw new Error(`Job ${job._id} has already written ${job.processed} vectors`);
    }
    await ctx.db.patch(job._id, {
      status: "running",
      attempts: job.attempts + 1,
      maxVectors: limit,
      errorSummary: undefined,
      updatedAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.embeddingJobs.step, { jobId: job._id });
  },
});

/** A job's progress, for checks from the command line. */
export const get = internalQuery({
  args: { jobId: v.id("embeddingJobs") },
  handler: (ctx, { jobId }) => ctx.db.get(jobId),
});
