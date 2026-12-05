/**
 * Starting an embedding job, shared by `embeddingJobs:start` and
 * `embeddingMigration:startBackfill`.
 */
import { internal } from "../../_generated/api";
import type { Id } from "../../_generated/dataModel";
import type { ActionCtx } from "../../_generated/server";
import { type Coverage, measureCoverage, type Scope } from "./coverage";

/**
 * Measures coverage, then starts a job for the passages without a current
 * vector. `maxVectors` pauses it after that many, for a measured trial batch.
 */
export async function startJob(
  ctx: ActionCtx,
  args: Scope & { maxVectors?: number },
): Promise<{ jobId: Id<"embeddingJobs">; coverage: Coverage }> {
  const { modelConfigId, translationCode, kinds } = args;
  const coverage = await measureCoverage(ctx, { modelConfigId, translationCode, kinds });
  const jobId: Id<"embeddingJobs"> = await ctx.runMutation(internal.embeddingJobs.create, {
    ...args,
    total: coverage.stale + coverage.missing,
  });
  return { jobId, coverage };
}
