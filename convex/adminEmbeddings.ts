/**
 * The embeddings dashboard's reads (plan section 10; ADR 0014): models, search
 * settings, jobs and coverage. Public so that the signed-in page can call them,
 * but every one checks that the caller is an administrator first. The
 * dashboard's actions are in `adminEmbeddingActions.ts`.
 */
import { v } from "convex/values";

import type { Doc, Id } from "./_generated/dataModel";
import { action, query } from "./_generated/server";
import { adminAccess, requireAdmin } from "./lib/admin";
import { type Coverage, measureCoverage, searchCorpus } from "./lib/embeddings/coverage";
import { ALLOWED_MODELS, findAllowedModel } from "./lib/embeddings/factory";
import { getSearchConfig } from "./lib/embeddings/models";
import type { ModelIdentity } from "./lib/embeddings/types";
import { committedQuerySet } from "./lib/search/querySet";

/** Enough for every model this project registers. */
const MAX_MODELS = 50;
/** The most recent jobs shown. */
const MAX_JOBS = 100;

export type ModelSummary = Pick<
  Doc<"embeddingModels">,
  "_id" | "provider" | "model" | "dimensions" | "revision" | "preprocessingVersion" | "status"
> & {
  /** Whether search uses it now, or would go back to it on rollback. */
  role: "active" | "rollback" | null;
  /** Whether the allowlist still has it: one that is not can't be built or served. */
  allowlisted: boolean;
  /** When its last job completed, or `null`. */
  lastIndexedAt: number | null;
};

export type JobSummary = Pick<
  Doc<"embeddingJobs">,
  | "_id"
  | "_creationTime"
  | "modelConfigId"
  | "status"
  | "kinds"
  | "total"
  | "processed"
  | "failed"
  | "attempts"
  | "tokens"
  | "updatedAt"
> & {
  translationCode: string | null;
  /** The job pauses once it has written this many vectors; `null` for no limit. */
  maxVectors: number | null;
  startedAt: number | null;
  completedAt: number | null;
  errorSummary: string | null;
};

export type Overview =
  | { access: "signed-out" | "forbidden" }
  | {
      access: "admin";
      /** `null` before the search settings are created. */
      settings: {
        activeModelConfigId: Id<"embeddingModels"> | null;
        previousModelConfigId: Id<"embeddingModels"> | null;
        rankingConfigVersion: string;
      } | null;
      models: ModelSummary[];
      /** Newest first. */
      jobs: JobSummary[];
      /** Allowlisted models with no record yet, which a backfill would register. */
      unregistered: ModelIdentity[];
      /** The query set validation runs on. */
      querySet: { version: string; status: string; queries: number };
    };

/**
 * Everything the dashboard shows except coverage, which reads every passage
 * and is checked on request (`coverage`). A caller who is not an
 * administrator learns only that.
 */
export const overview = query({
  args: {},
  handler: async (ctx): Promise<Overview> => {
    const access = await adminAccess(ctx);
    if (access !== "admin") return { access };

    const config = await getSearchConfig(ctx);
    const querySet = committedQuerySet();
    const models = await ctx.db.query("embeddingModels").take(MAX_MODELS);
    const jobs = await ctx.db.query("embeddingJobs").order("desc").take(MAX_JOBS);
    const translationCodes = new Map<Id<"translations">, string | null>();
    for (const job of jobs) {
      if (!translationCodes.has(job.translationId)) {
        translationCodes.set(job.translationId, (await ctx.db.get(job.translationId))?.code ?? null);
      }
    }

    const lastIndexedAt = (modelId: Id<"embeddingModels">) => {
      const times = jobs
        .filter((job) => job.modelConfigId === modelId && job.status === "completed")
        .map((job) => job.completedAt ?? job.updatedAt);
      return times.length ? Math.max(...times) : null;
    };

    return {
      access,
      settings: config && {
        activeModelConfigId: config.activeModelConfigId ?? null,
        previousModelConfigId: config.previousModelConfigId ?? null,
        rankingConfigVersion: config.rankingConfigVersion,
      },
      models: models.map((model) => ({
        _id: model._id,
        provider: model.provider,
        model: model.model,
        dimensions: model.dimensions,
        revision: model.revision,
        preprocessingVersion: model.preprocessingVersion,
        status: model.status,
        role:
          config?.activeModelConfigId === model._id
            ? "active"
            : config?.previousModelConfigId === model._id
              ? "rollback"
              : null,
        allowlisted: findAllowedModel(model)?.routingKey === model.routingKey,
        lastIndexedAt: lastIndexedAt(model._id),
      })),
      jobs: jobs.map((job) => ({
        _id: job._id,
        _creationTime: job._creationTime,
        modelConfigId: job.modelConfigId,
        status: job.status,
        kinds: job.kinds,
        total: job.total,
        processed: job.processed,
        failed: job.failed,
        attempts: job.attempts,
        tokens: job.tokens,
        updatedAt: job.updatedAt,
        translationCode: translationCodes.get(job.translationId) ?? null,
        maxVectors: job.maxVectors ?? null,
        startedAt: job.startedAt ?? null,
        completedAt: job.completedAt ?? null,
        errorSummary: job.errorSummary ?? null,
      })),
      unregistered: ALLOWED_MODELS.filter(
        (allowed) => !models.some((model) => findAllowedModel(model) === allowed),
      ).map(({ provider, model, dimensions, revision, preprocessingVersion }) => ({
        provider,
        model,
        dimensions,
        revision,
        preprocessingVersion,
      })),
      querySet: {
        version: querySet.dataset.version,
        status: querySet.dataset.status,
        queries: querySet.queries.length,
      },
    };
  },
});

/**
 * A model's coverage of everything search reads. It reads every passage, one
 * page per query, so the page asks for it on request rather than on load.
 */
export const coverage = action({
  args: { modelConfigId: v.id("embeddingModels") },
  handler: async (ctx, { modelConfigId }): Promise<Coverage> => {
    await requireAdmin(ctx);
    return await measureCoverage(ctx, searchCorpus(modelConfigId));
  },
});
