/**
 * Backfilling a new model while the active one serves search, and validating
 * it before it is marked `ready` (plan section 10, steps 1 to 6; ADR 0013).
 *
 * `startBackfill` registers an allowlisted target as `building` and starts an
 * embedding job over everything search reads; run again, it catches up on
 * passages whose text changed. Search keeps reading the active model the
 * whole time: it pins one model per request and filters every vector search
 * on it, so the target's vectors are never compared with a query until the
 * target is activated (`embeddingCutover.ts`). `validate` checks coverage,
 * then runs the evaluation set on the target and on what search serves now,
 * and marks the target `ready` only when every gate passes
 * (`lib/embeddings/gates.ts`).
 * Real provider calls cost money: a backfill or a validation on the cloud
 * needs the owner's approval.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { type Coverage, measureCoverage, searchCorpus } from "./lib/embeddings/coverage";
import { coverageGate, type Gate, qualityGates } from "./lib/embeddings/gates";
import { startJob } from "./lib/embeddings/jobs";
import { getSearchConfig, register } from "./lib/embeddings/models";
import { requireAllowedModel } from "./lib/embeddings/registry";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";
import {
  type EvaluatedQuery,
  evaluateQuery,
  evaluationDataset,
  type EvaluationDataset,
  evaluationQuery,
  type EvaluationReport,
  evaluationReport,
} from "./lib/search/evaluate";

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

/**
 * The target to validate and what search serves now. Refuses a retired
 * model, the active one, and one with a job still running.
 */
export const candidate = internalQuery({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }) => {
    const target = await requireDoc(ctx, modelConfigId);
    requireAllowedModel(target);
    if (target.status === "retired") throw new Error(`Model ${target._id} is retired`);
    const config = await getSearchConfig(ctx);
    if (config?.activeModelConfigId === target._id) {
      throw new Error(`Model ${target._id} already serves search`);
    }
    const jobs = await ctx.db
      .query("embeddingJobs")
      .withIndex("by_model", (q) => q.eq("modelConfigId", target._id))
      .collect();
    if (jobs.some((job) => job.status === "pending" || job.status === "running")) {
      throw new Error(`Model ${target._id} has a job running; validate it once the job ends`);
    }
    const baseline = config?.activeModelConfigId
      ? await requireDoc(ctx, config.activeModelConfigId)
      : null;
    if (baseline && baseline.status !== "ready") {
      throw new Error("The active model is not ready");
    }
    return {
      target,
      baseline,
      backfillTokens: jobs.reduce((sum, job) => sum + job.tokens, 0),
    };
  },
});

/**
 * Marks a validated target `ready`, if search still serves what it was
 * compared with. A model already `ready` stays so.
 */
export const setReady = internalMutation({
  args: {
    modelConfigId: v.id("embeddingModels"),
    baselineModelConfigId: v.union(v.id("embeddingModels"), v.null()),
  },
  handler: async (ctx, { modelConfigId, baselineModelConfigId }) => {
    const model = await requireDoc(ctx, modelConfigId);
    requireAllowedModel(model);
    if (model.status === "retired") throw new Error(`Model ${model._id} is retired`);
    const config = await getSearchConfig(ctx);
    if ((config?.activeModelConfigId ?? null) !== baselineModelConfigId) {
      throw new Error("Search changed models during validation; validate again");
    }
    if (model.status === "building") await ctx.db.patch(model._id, { status: "ready" });
  },
});

export type Validation = {
  modelConfigId: Id<"embeddingModels">;
  /** What the target was compared with: the active model, or `null` for keyword search. */
  baselineModelConfigId: Id<"embeddingModels"> | null;
  /** Whether every gate passed. */
  passed: boolean;
  /** The target's status afterwards. */
  status: Doc<"embeddingModels">["status"];
  dataset: EvaluationDataset;
  gates: Gate[];
  coverage: Coverage;
  /** `null` when coverage failed: the set is not run on an incomplete model. */
  evaluation: { baseline: EvaluationReport; target: EvaluationReport } | null;
  cost: {
    /** Tokens the target's jobs reported, for the whole backfill. */
    backfillTokens: number;
    /** Tokens billed for query vectors in this run, per side. */
    queryTokens: { baseline: number; target: number } | null;
  };
};

/**
 * Checks the target's coverage of everything search reads, then runs the
 * evaluation set on it and on what search serves now, query by query, and
 * marks it `ready` when every gate passes. Each text query is embedded once
 * per model: about 60 provider requests for the committed set.
 */
export const validate = internalAction({
  args: {
    modelConfigId: v.id("embeddingModels"),
    dataset: evaluationDataset,
    queries: v.array(evaluationQuery),
  },
  handler: async (ctx, { modelConfigId, dataset, queries }): Promise<Validation> => {
    const { target, baseline, backfillTokens }: {
      target: Doc<"embeddingModels">;
      baseline: Doc<"embeddingModels"> | null;
      backfillTokens: number;
    } = await ctx.runQuery(internal.embeddingMigration.candidate, { modelConfigId });
    const coverage = await measureCoverage(ctx, searchCorpus(target._id));
    const covered = coverageGate(coverage);
    const result = {
      modelConfigId: target._id,
      baselineModelConfigId: baseline?._id ?? null,
      dataset,
      coverage,
    };
    if (!covered.passed) {
      return {
        ...result,
        passed: false,
        status: target.status,
        gates: [covered],
        evaluation: null,
        cost: { backfillTokens, queryTokens: null },
      };
    }

    // Query by query, taking turns to go first, so that a slow moment or a
    // cold start does not fall on one side only.
    const now: EvaluatedQuery[] = [];
    const next: EvaluatedQuery[] = [];
    for (const [index, item] of queries.entries()) {
      if (index % 2 === 0) {
        now.push(await evaluateQuery(ctx, item, baseline));
        next.push(await evaluateQuery(ctx, item, target));
      } else {
        next.push(await evaluateQuery(ctx, item, target));
        now.push(await evaluateQuery(ctx, item, baseline));
      }
    }
    const evaluation = {
      baseline: evaluationReport(now, baseline),
      target: evaluationReport(next, target),
    };
    const gates = [covered, ...qualityGates(evaluation.baseline, evaluation.target)];
    const passed = gates.every((gate) => gate.passed);
    if (passed) {
      await ctx.runMutation(internal.embeddingMigration.setReady, {
        modelConfigId: target._id,
        baselineModelConfigId: result.baselineModelConfigId,
      });
    }
    return {
      ...result,
      passed,
      status: passed ? "ready" : target.status,
      gates,
      evaluation,
      cost: {
        backfillTokens,
        queryTokens: {
          baseline: evaluation.baseline.queryTokens,
          target: evaluation.target.queryTokens,
        },
      },
    };
  },
});
