// The embeddings dashboard's actions (ADR 0014): only an administrator may
// run them, and each runs the same internal step as the command line, with
// its checks. Identities are made up; convex-test stands in for a Clerk
// token. OpenAI is faked: no request leaves the test.
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import querySetFile from "../../evaluation/search-queries.json";
import { isAdminFailed, isAdminRefused } from "../../convex/lib/admin";
import { ALLOWED_MODELS } from "../../convex/lib/embeddings/factory";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import { fixture } from "./fixtures";
import { modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

const ADMIN = { subject: "user_admin", issuer: "https://clerk.test" };
const OTHER = { subject: "user_other", issuer: "https://clerk.test" };

const large = ALLOWED_MODELS.find((allowed) => allowed.model === "text-embedding-3-large")!;
const TARGET = {
  provider: large.provider,
  model: large.model,
  dimensions: large.dimensions,
  revision: large.revision,
  preprocessingVersion: large.preprocessingVersion,
};

/** What the fake endpoint was asked, request by request. */
let requests: { model: string; input: string[] }[];

beforeEach(() => {
  requests = [];
  vi.useFakeTimers();
  vi.stubEnv("ADMIN_USER_IDS", ADMIN.subject);
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    requests.push(body);
    return new Response(
      JSON.stringify({
        object: "list",
        model: body.model,
        data: body.input.map((_, index) => ({
          object: "embedding",
          index,
          embedding: Array.from({ length: 1536 }, (_, i) => (i === 7 ? 1 : 0)),
        })),
        usage: { prompt_tokens: body.input.length * 10, total_tokens: body.input.length * 10 },
      }),
    );
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Psalm 3 in the BSB, with the first model serving search. */
async function deployment() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
  await t.mutation(internal.embeddingAdmin.ensureSearchConfig, { rankingConfigVersion: "test" });
  const activeId = await t.mutation(internal.embeddingAdmin.registerModel, modelIdentity());
  const passages = await rows(t, "passages");
  for (const [index, passage] of passages.entries()) {
    await t.mutation(internal.embeddingAdmin.upsertEmbedding1536, {
      passageId: passage._id,
      modelConfigId: activeId,
      contentHash: passage.contentHash,
      vector: Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0)),
    });
  }
  await t.run((ctx) => ctx.db.patch(activeId, { status: "ready" }));
  await t.mutation(internal.embeddingCutover.switchModel, {
    modelConfigId: activeId,
    expectedActiveModelConfigId: null,
  });
  return { t, activeId, passages: passages.length };
}

type Backend = Awaited<ReturnType<typeof deployment>>["t"];

/** Builds the target through the dashboard and waits for its job to end. */
async function backfilled(t: Backend, maxVectors?: number) {
  const backfill = await t
    .withIdentity(ADMIN)
    .action(api.adminEmbeddingActions.startBackfill, {
      ...TARGET,
      ...(maxVectors === undefined ? {} : { maxVectors }),
    });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return backfill;
}

async function thrown(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ConvexError);
  return (error as ConvexError<Record<string, string>>).data as unknown;
}

const settings = (t: Backend) =>
  t.run(async (ctx) => {
    const config = await ctx.db.query("searchConfig").unique();
    return {
      active: config?.activeModelConfigId ?? null,
      previous: config?.previousModelConfigId ?? null,
    };
  });

describe("who may act", () => {
  test("every action refuses a visitor who is not signed in, and other users", async () => {
    const { t, activeId } = await deployment();
    const [translation] = await rows(t, "translations");
    const jobId = await t.run((ctx) =>
      ctx.db.insert("embeddingJobs", {
        modelConfigId: activeId,
        translationId: translation._id,
        kinds: ["verse"],
        status: "paused",
        total: 1,
        processed: 0,
        failed: 0,
        attempts: 1,
        tokens: 0,
        updatedAt: 0,
      }),
    );
    const before = await t.run(async (ctx) => ({
      models: await ctx.db.query("embeddingModels").collect(),
      jobs: await ctx.db.query("embeddingJobs").collect(),
      vectors: (await ctx.db.query("embeddings_1536").collect()).length,
      config: await ctx.db.query("searchConfig").unique(),
    }));
    const a = api.adminEmbeddingActions;

    for (const [caller, code] of [
      [t, "signed-out"],
      [t.withIdentity(OTHER), "forbidden"],
    ] as const) {
      const calls: Promise<unknown>[] = [
        caller.action(a.startBackfill, TARGET),
        caller.mutation(a.pauseJob, { jobId }),
        caller.mutation(a.resumeJob, { jobId }),
        caller.action(a.validate, { modelConfigId: activeId }),
        caller.action(a.activate, { modelConfigId: activeId }),
        caller.action(a.rollback, { allowIncomplete: true }),
        caller.mutation(a.retire, { modelConfigId: activeId, endRollback: true }),
        caller.mutation(a.cleanup, { modelConfigId: activeId }),
      ];
      for (const call of calls) {
        const data = await thrown(call);
        expect(data).toEqual({ code });
        expect(isAdminRefused(data)).toBe(true);
      }
    }

    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(requests).toEqual([]);
    expect(
      await t.run(async (ctx) => ({
        models: await ctx.db.query("embeddingModels").collect(),
        jobs: await ctx.db.query("embeddingJobs").collect(),
        vectors: (await ctx.db.query("embeddings_1536").collect()).length,
        config: await ctx.db.query("searchConfig").unique(),
      })),
    ).toEqual(before);
  });

  test("a step's refusal reaches the page with its reason", async () => {
    const { t, activeId } = await deployment();
    const data = await thrown(
      t.withIdentity(ADMIN).mutation(api.adminEmbeddingActions.retire, { modelConfigId: activeId }),
    );
    expect(isAdminFailed(data)).toBe(true);
    expect(data).toEqual({
      code: "failed",
      message: expect.stringContaining("serves search; activate another first"),
    });
    expect((await t.run((ctx) => ctx.db.get(activeId)))?.status).toBe("ready");
  });
});

describe("what an administrator can do", () => {
  test("start a trial backfill, then resume it without the limit", async () => {
    const { t, activeId, passages } = await deployment();
    const backfill = await backfilled(t, 2);
    expect(backfill).toMatchObject({ activeModelConfigId: activeId });
    const job = () => t.run((ctx) => ctx.db.get(backfill.jobId));
    expect(await job()).toMatchObject({ status: "paused", processed: 2, maxVectors: 2 });

    const admin = t.withIdentity(ADMIN);
    // The trial's limit is reached: resuming it unchanged is refused.
    expect(
      await thrown(admin.mutation(api.adminEmbeddingActions.resumeJob, { jobId: backfill.jobId })),
    ).toEqual({ code: "failed", message: expect.stringContaining("has already written 2 vectors") });

    await admin.mutation(api.adminEmbeddingActions.resumeJob, {
      jobId: backfill.jobId,
      maxVectors: null,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await job()).toMatchObject({ status: "completed", processed: passages, attempts: 2 });
    expect(requests.every((request) => request.model === TARGET.model)).toBe(true);
    // Search never moved.
    expect(await settings(t)).toEqual({ active: activeId, previous: null });
  });

  test("pause a running job", async () => {
    const { t } = await deployment();
    const backfill = await t
      .withIdentity(ADMIN)
      .action(api.adminEmbeddingActions.startBackfill, TARGET);
    await t.withIdentity(ADMIN).mutation(api.adminEmbeddingActions.pauseJob, {
      jobId: backfill.jobId,
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.get(backfill.jobId))).toMatchObject({
      status: "paused",
      processed: 0,
    });
  });

  test("validate on the committed query set, which the caller cannot replace", async () => {
    const { t, activeId } = await deployment();
    const { modelConfigId } = await backfilled(t);
    requests = [];

    const validation = await t
      .withIdentity(ADMIN)
      .action(api.adminEmbeddingActions.validate, { modelConfigId });
    expect(validation).toMatchObject({
      modelConfigId,
      baselineModelConfigId: activeId,
      dataset: { version: querySetFile.version, status: querySetFile.status },
    });
    expect(validation.coverage).toMatchObject({ stale: 0, missing: 0 });
    expect(validation.evaluation?.target.queries).toHaveLength(querySetFile.queries.length);
    expect(requests.length).toBeGreaterThan(0);
  });

  test("activate, roll back, retire and clean up", async () => {
    const { t, activeId } = await deployment();
    const { modelConfigId: targetId } = await backfilled(t);
    const admin = t.withIdentity(ADMIN);
    const a = api.adminEmbeddingActions;

    // Not validated: activation is refused.
    expect(await thrown(admin.action(a.activate, { modelConfigId: targetId }))).toEqual({
      code: "failed",
      message: expect.stringContaining("is building, not ready"),
    });

    await t.run((ctx) => ctx.db.patch(targetId, { status: "ready" }));
    expect(await admin.action(a.activate, { modelConfigId: targetId })).toMatchObject({
      switched: true,
      replacedModelConfigId: activeId,
    });
    expect(await settings(t)).toEqual({ active: targetId, previous: activeId });

    expect(await admin.action(a.rollback, {})).toMatchObject({
      switched: true,
      modelConfigId: activeId,
    });
    expect(await settings(t)).toEqual({ active: activeId, previous: targetId });

    // The rollback target is kept unless that is given up on purpose.
    expect(await thrown(admin.mutation(a.retire, { modelConfigId: targetId }))).toEqual({
      code: "failed",
      message: expect.stringContaining("is the rollback target"),
    });
    await admin.mutation(a.retire, { modelConfigId: targetId, endRollback: true });
    expect(await settings(t)).toEqual({ active: activeId, previous: null });

    const vectors = (modelId: Id<"embeddingModels">) =>
      t.run(
        async (ctx) =>
          (
            await ctx.db
              .query("embeddings_1536")
              .withIndex("by_model", (q) => q.eq("modelConfigId", modelId))
              .collect()
          ).length,
      );
    const activeVectors = await vectors(activeId);
    expect(await vectors(targetId)).toBeGreaterThan(0);

    await admin.mutation(a.cleanup, { modelConfigId: targetId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await vectors(targetId)).toBe(0);
    expect(await vectors(activeId)).toBe(activeVectors);
  });
});

describe("what the overview gives the actions", () => {
  test("allowlisted models not yet registered, the query set and each job's limit", async () => {
    const { t } = await deployment();
    const admin = t.withIdentity(ADMIN);
    let overview = await admin.query(api.adminEmbeddings.overview, {});
    if (overview.access !== "admin") throw new Error("expected admin access");
    expect(overview.unregistered).toEqual([TARGET]);
    expect(overview.querySet).toEqual({
      version: querySetFile.version,
      status: querySetFile.status,
      queries: querySetFile.queries.length,
    });

    await backfilled(t, 2);
    overview = await admin.query(api.adminEmbeddings.overview, {});
    if (overview.access !== "admin") throw new Error("expected admin access");
    expect(overview.unregistered).toEqual([]);
    expect(overview.jobs[0]).toMatchObject({ status: "paused", maxVectors: 2 });
  });
});
