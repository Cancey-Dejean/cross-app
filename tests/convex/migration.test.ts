// Backfilling the Phase 7 target model while the active model serves search
// (plan section 10, steps 1 to 3). Passages come from the committed BSB
// fixtures; vectors are made-up unit vectors, and OpenAI is faked: no request
// leaves the test.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ALLOWED_MODELS } from "../../convex/lib/embeddings/factory";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import { fixture } from "./fixtures";
import { type Backend, modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

const admin = internal.embeddingAdmin;
const migration = internal.embeddingMigration;
const jobs = internal.embeddingJobs;

function identity(model: string) {
  const found = ALLOWED_MODELS.find((allowed) => allowed.model === model);
  if (!found) throw new Error(`${model} is not allowlisted`);
  const { provider, dimensions, revision, preprocessingVersion } = found;
  return { provider, model, dimensions, revision, preprocessingVersion };
}
const ACTIVE = modelIdentity();
const TARGET = identity("text-embedding-3-large");

/** A unit vector of 1,536 numbers pointing along one axis. */
function axis(index: number) {
  return Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0));
}

/** The axis every query vector points along. */
const QUERY_AXIS = 7;
/** What the fake endpoint was asked, request by request. */
let requests: { model: string; input: string[] }[];
/** Whether the fake refuses the target model's requests. */
let targetFails: boolean;

/**
 * Every vector the fake returns, for either model, is the query's own vector.
 * A target vector that reached a search would tie for the best match, so any
 * leak changes the results.
 */
function fakeOpenAi() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    requests.push(body);
    if (targetFails && body.model === TARGET.model) {
      return new Response("synthetic error", { status: 400 });
    }
    return new Response(
      JSON.stringify({
        object: "list",
        model: body.model,
        data: body.input.map((_, index) => ({
          object: "embedding",
          index,
          embedding: axis(QUERY_AXIS),
        })),
        usage: { prompt_tokens: body.input.length * 10, total_tokens: body.input.length * 10 },
      }),
    );
  });
}

beforeEach(() => {
  requests = [];
  targetFails = false;
  vi.useFakeTimers();
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  fakeOpenAi();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/**
 * Mark 7 and Psalm 3 in the BSB, with the first model active. Its vectors
 * cover a few passages, each along its own axis, none the query's.
 */
async function serving() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  for (const name of ["MRK-7", "PSA-3"]) {
    await t.mutation(internal.ingestion.chapter, fixture("BSB", name));
  }
  const activeId = await t.mutation(admin.registerModel, ACTIVE);
  const vectors: Record<string, number[]> = {
    // Nearest to the query: both share part of its axis.
    "PSA.3.1": axis(QUERY_AXIS).map((x, i) => (i === 0 ? 1 : x)),
    "MRK.7.6": axis(QUERY_AXIS).map((x, i) => (i === 1 ? 2 : x)),
    "MRK.7.15": axis(2),
  };
  const passages = await rows(t, "passages");
  for (const [key, vector] of Object.entries(vectors)) {
    const passage = passages.find((row) => row.key === key)!;
    await t.mutation(admin.upsertEmbedding1536, {
      passageId: passage._id,
      modelConfigId: activeId,
      contentHash: passage.contentHash,
      vector,
    });
  }
  await t.run((ctx) => ctx.db.patch(activeId, { status: "ready" }));
  await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
  await t.mutation(internal.embeddingCutover.switchModel, {
    modelConfigId: activeId,
    expectedActiveModelConfigId: null,
  });
  return { t, activeId };
}

async function backfill(t: Backend, maxVectors?: number) {
  const started = await t.action(migration.startBackfill, {
    ...TARGET,
    ...(maxVectors === undefined ? {} : { maxVectors }),
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return started;
}

async function resume(t: Backend, jobId: Id<"embeddingJobs">) {
  await t.mutation(jobs.resume, { jobId, maxVectors: null });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

const job = (t: Backend, jobId: Id<"embeddingJobs">) => t.query(jobs.get, { jobId });

/** Ranked search, as the public search ranks a question. */
function ranked(t: Backend, query = "lord", filters = {}) {
  return t.action(internal.search.ranked, { query, filters });
}

const sentFor = (model: string) =>
  requests.filter((request) => request.model === model).flatMap((request) => request.input);

describe("starting a backfill", () => {
  test("builds the target over everything search reads, leaving search on the active model", async () => {
    const { t, activeId } = await serving();
    const passages = await rows(t, "passages");

    const started = await backfill(t);
    expect(started).toMatchObject({
      activeModelConfigId: activeId,
      coverage: { passages: passages.length, current: 0, missing: passages.length },
    });
    const target = await t.run((ctx) => ctx.db.get(started.modelConfigId));
    expect(target).toMatchObject({ ...TARGET, status: "building", routingKey: "embeddings_1536" });
    expect(await job(t, started.jobId)).toMatchObject({
      status: "completed",
      kinds: ["verse", "context"],
      total: passages.length,
      processed: passages.length,
    });
    expect(sentFor(TARGET.model)).toHaveLength(passages.length);

    const [config] = await rows(t, "searchConfig");
    expect(config).toMatchObject({ activeModelConfigId: activeId });
    expect(config.previousModelConfigId).toBeUndefined();
  });

  test("again finds the same target and redoes nothing", async () => {
    const { t } = await serving();
    const first = await backfill(t);
    const second = await backfill(t);
    expect(second.modelConfigId).toBe(first.modelConfigId);
    expect(second.coverage).toMatchObject({ missing: 0, stale: 0 });
    expect(await job(t, second.jobId)).toMatchObject({ status: "completed", processed: 0 });
    expect(await rows(t, "embeddingModels")).toHaveLength(2);
  });

  test("refuses to rebuild the model search uses", async () => {
    const { t } = await serving();
    await expect(t.action(migration.startBackfill, ACTIVE)).rejects.toThrow(
      "already serves search",
    );
    expect(await rows(t, "embeddingJobs")).toHaveLength(0);
  });

  test("refuses a target that is not allowlisted", async () => {
    const { t } = await serving();
    await expect(
      t.action(migration.startBackfill, { ...TARGET, dimensions: 3072 }),
    ).rejects.toThrow("not allowlisted");
    expect(await rows(t, "embeddingModels")).toHaveLength(1);
  });

  test("refuses a retired target", async () => {
    const { t } = await serving();
    const targetId = await t.mutation(admin.registerModel, TARGET);
    await t.run((ctx) => ctx.db.patch(targetId, { status: "retired" }));
    await expect(t.action(migration.startBackfill, TARGET)).rejects.toThrow("retired");
    expect(await rows(t, "embeddingJobs")).toHaveLength(0);
  });

  test("works before any model is active", async () => {
    const t = testBackend();
    await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
    await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
    const started = await backfill(t);
    expect(started.activeModelConfigId).toBeNull();
    expect(await job(t, started.jobId)).toMatchObject({ status: "completed" });
  });
});

describe("search during a backfill", () => {
  test("ranks the same results before, during and after it, from the active model", async () => {
    const { t, activeId } = await serving();
    const before = await ranked(t);
    expect(before.mode).toBe("hybrid");
    expect(before.results[0]).toMatchObject({ key: "PSA.3.1", matchType: "hybrid" });
    expect(before.results.map((r) => r.key)).toContain("MRK.7.6");

    const started = await backfill(t, 20);
    expect(await job(t, started.jobId)).toMatchObject({ status: "paused", processed: 20 });
    expect(await ranked(t)).toEqual(before);
    const { vector } = await t.action(internal.search.candidates, { query: "lord", filters: {} });
    expect(vector).toMatchObject({ status: "ok", modelConfigId: activeId });

    await resume(t, started.jobId);
    expect(await job(t, started.jobId)).toMatchObject({ status: "completed" });
    expect(await ranked(t)).toEqual(before);

    // Queries went to the active model only; the target got passages only.
    expect(sentFor(ACTIVE.model)).toEqual(["lord", "lord", "lord", "lord"]);
    expect(sentFor(TARGET.model)).not.toContain("lord");
  });

  test.each([
    ["a book", { bookKey: "MRK" }],
    ["a testament", { testament: "new" as const }],
  ])("stays on the active model within %s", async (_, filters) => {
    const { t, activeId } = await serving();
    await backfill(t);
    const mark = (await rows(t, "passages")).find((row) => row.key === "MRK.7.6")!;
    const { vector } = await t.action(internal.search.candidates, {
      query: "a question",
      filters,
      limit: 1,
    });
    expect(vector).toMatchObject({
      status: "ok",
      modelConfigId: activeId,
      hits: [{ passageId: mark._id }],
    });
  });

  test("goes on, still hybrid, when the target's requests fail", async () => {
    const { t } = await serving();
    const before = await ranked(t);
    targetFails = true;
    const started = await backfill(t);
    expect(await job(t, started.jobId)).toMatchObject({ status: "failed", processed: 0 });
    const during = await ranked(t);
    expect(during).toEqual(before);
    expect(during.degradedReason).toBeUndefined();
  });

  test("the public search answers from the active model throughout", async () => {
    const { t } = await serving();
    await backfill(t, 20);
    const gateway = "test-gateway-secret-0123456789abcdef";
    vi.stubEnv("SEARCH_GATEWAY_SECRET", gateway);
    const result = await t.action(api.search.search, {
      query: "lord",
      filters: {},
      visitor: "00000000-0000-4000-8000-000000000001",
      gateway,
    });
    expect(result).toMatchObject({ kind: "results", mode: "hybrid" });
    expect(result.kind === "results" && result.results[0]).toMatchObject({
      key: "PSA.3.1",
      matchType: "hybrid",
    });
  });
});

describe("status", () => {
  test("reports the target's jobs and coverage, and that search does not use it", async () => {
    const { t } = await serving();
    const passages = await rows(t, "passages");
    const started = await backfill(t, 20);

    const status = await t.action(migration.status, { modelConfigId: started.modelConfigId });
    expect(status).toMatchObject({
      model: { model: TARGET.model, status: "building" },
      active: false,
      jobs: [{ jobId: started.jobId, status: "paused", processed: 20, tokens: 200 }],
      coverage: { passages: passages.length, current: 20, missing: passages.length - 20 },
    });
  });
});
