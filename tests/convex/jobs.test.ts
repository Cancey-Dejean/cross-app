// Embedding jobs and coverage, against a fake OpenAI endpoint: no request
// leaves the test. Passages come from the committed BSB fixtures; vectors and
// changed passage text are synthetic.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import { fixture } from "./fixtures";
import { modelIdentity, rows, type Backend } from "./seed";
import { testBackend } from "./setup";

const jobs = internal.embeddingJobs;
const coverage = internal.embeddingCoverage;
const BOTH = ["verse", "context"] as ("verse" | "context")[];

/** What the fake endpoint was asked, request by request. */
let requests: string[][];
/** Replies to give before succeeding, in order: an HTTP status each. */
let failures: { status: number; headers?: Record<string, string> }[];

function fakeOpenAi() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const failure = failures.shift();
    if (failure) return new Response("synthetic error", failure);
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    requests.push(body.input);
    return new Response(
      JSON.stringify({
        object: "list",
        model: body.model,
        data: body.input.map((_, index) => ({
          object: "embedding",
          index,
          embedding: Array.from({ length: 1536 }, (_, i) => (i === index % 1536 ? 1 : 0)),
        })),
        usage: { prompt_tokens: body.input.length * 10, total_tokens: body.input.length * 10 },
      }),
    );
  });
}

beforeEach(() => {
  requests = [];
  failures = [];
  vi.useFakeTimers();
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  fakeOpenAi();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function corpus(...names: string[]) {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  for (const name of names) {
    await t.mutation(internal.ingestion.chapter, fixture("BSB", name));
  }
  const modelConfigId = await t.mutation(internal.embeddingAdmin.registerModel, modelIdentity());
  return { t, modelConfigId };
}

const ALL = ["ACT-10", "DEU-14", "LEV-11", "MRK-7", "PSA-3", "ROM-14"];

function scope(modelConfigId: Id<"embeddingModels">, kinds = BOTH) {
  return { modelConfigId, translationCode: "BSB", kinds };
}

/** Starts a job and runs it until it stops. */
async function run(
  t: Backend,
  args: ReturnType<typeof scope> & { maxVectors?: number },
) {
  const { jobId } = await t.action(jobs.start, args);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return (await t.query(jobs.get, { jobId }))!;
}

async function resume(t: Backend, jobId: Id<"embeddingJobs">, maxVectors?: number | null) {
  await t.mutation(jobs.resume, { jobId, ...(maxVectors === undefined ? {} : { maxVectors }) });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return (await t.query(jobs.get, { jobId }))!;
}

const sent = () => requests.flat().length;

describe("a job", () => {
  test("gives every passage in scope a vector, and coverage confirms it", async () => {
    const { t, modelConfigId } = await corpus("PSA-3", "ROM-14");
    const passages = await rows(t, "passages");

    const job = await run(t, scope(modelConfigId));
    expect(job).toMatchObject({
      status: "completed",
      total: passages.length,
      processed: passages.length,
      failed: 0,
      attempts: 1,
      tokens: passages.length * 10,
    });
    expect(sent()).toBe(passages.length);
    expect(await rows(t, "embeddings_1536")).toHaveLength(passages.length);
    expect(await rows(t, "embeddingRecords")).toHaveLength(passages.length);
    expect(await t.action(coverage.check, scope(modelConfigId))).toEqual({
      passages: passages.length,
      current: passages.length,
      stale: 0,
      missing: 0,
      examples: [],
    });
  });

  test("sends each passage's text, in batches within the request limit", async () => {
    const { t, modelConfigId } = await corpus(...ALL);
    await run(t, scope(modelConfigId));
    const passages = await rows(t, "passages");
    expect(requests.length).toBeGreaterThan(1);
    expect(Math.max(...requests.map((r) => r.length))).toBeLessThanOrEqual(64);
    expect(requests.flat().sort()).toEqual(passages.map((p) => p.searchText).sort());
  });

  test("embeds only the kinds asked for", async () => {
    const { t, modelConfigId } = await corpus("ROM-14");
    const job = await run(t, scope(modelConfigId, ["verse"]));
    expect(job.processed).toBe(23);
    const both = await t.action(coverage.check, scope(modelConfigId));
    expect(both).toMatchObject({ current: 23, missing: 4, examples: expect.any(Array) });
    expect(both.examples).toHaveLength(4);
  });

  test("again writes nothing that is still current", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    await run(t, scope(modelConfigId));
    requests = [];
    const again = await run(t, scope(modelConfigId));
    expect(again).toMatchObject({ status: "completed", total: 0, processed: 0 });
    expect(requests).toEqual([]);
  });

  test("redoes a passage whose text changed", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    await run(t, scope(modelConfigId));
    const [passage] = await rows(t, "passages");
    await t.run((ctx) =>
      ctx.db.patch(passage._id, { searchText: "synthetic change", contentHash: "synthetic" }),
    );
    expect(await t.action(coverage.check, scope(modelConfigId))).toMatchObject({
      stale: 1,
      examples: [passage.key],
    });

    requests = [];
    const job = await run(t, scope(modelConfigId));
    expect(job).toMatchObject({ total: 1, processed: 1 });
    expect(requests).toEqual([["synthetic change"]]);
    expect(await t.action(coverage.check, scope(modelConfigId))).toMatchObject({ stale: 0 });
  });

  test("retries a busy provider", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    failures = [{ status: 429, headers: { "retry-after": "1" } }, { status: 503 }];
    const job = await run(t, scope(modelConfigId));
    expect(job).toMatchObject({ status: "completed", failed: 0, processed: 9 });
  });
});

describe("failure and resume", () => {
  test("a failed job resumes from its last checkpoint without redoing work", async () => {
    const { t, modelConfigId } = await corpus(...ALL);
    const total = (await rows(t, "passages")).length;
    // The second request is refused; a 400 is not retried.
    let calls = 0;
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) =>
      ++calls === 2 ? new Response("synthetic bad request", { status: 400 }) : real(url, init),
    );

    const failed = await run(t, scope(modelConfigId));
    expect(failed).toMatchObject({ status: "failed", failed: 1, processed: 64 });
    expect(failed.errorSummary).toContain("HTTP 400");
    expect(failed.cursor).toBeDefined();

    const done = await resume(t, failed._id);
    expect(done).toMatchObject({ status: "completed", processed: total, attempts: 2, failed: 1 });
    expect(done.errorSummary).toBeUndefined();
    expect(sent()).toBe(total);
    expect(await rows(t, "embeddings_1536")).toHaveLength(total);
  });

  test("a trial batch pauses at its limit, and resumes without one", async () => {
    const { t, modelConfigId } = await corpus("ROM-14");
    const paused = await run(t, { ...scope(modelConfigId), maxVectors: 10 });
    expect(paused).toMatchObject({ status: "paused", processed: 10, maxVectors: 10 });
    expect(sent()).toBe(10);

    const done = await resume(t, paused._id, null);
    expect(done).toMatchObject({ status: "completed", processed: 27 });
    expect(done.maxVectors).toBeUndefined();
    expect(sent()).toBe(27);
  });

  test("a paused job stops after its step, and blocks a second job", async () => {
    const { t, modelConfigId } = await corpus(...ALL);
    const { jobId } = await t.action(jobs.start, scope(modelConfigId));
    await t.mutation(jobs.pause, { jobId });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const job = (await t.query(jobs.get, { jobId }))!;
    expect(job.status).toBe("paused");
    expect(job.processed).toBeLessThanOrEqual(64);
    await expect(t.action(jobs.start, scope(modelConfigId))).rejects.toThrow("is paused");
  });

  test("a second step from the same checkpoint writes nothing", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    const [passage] = await rows(t, "passages");
    const jobId = await t.mutation(jobs.create, { ...scope(modelConfigId), total: 1 });
    const batch = {
      jobId,
      next: passage.key,
      done: false,
      tokens: 1,
      vectors: [{ passageId: passage._id, contentHash: passage.contentHash, vector: Array(1536).fill(0.5) }],
    };
    await t.mutation(jobs.checkpoint, batch);
    await t.mutation(jobs.checkpoint, batch);
    expect((await t.query(jobs.get, { jobId }))).toMatchObject({ processed: 1, tokens: 1, cursor: passage.key });
  });

  test("a vector made from text that has since changed is not written", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    const [passage] = await rows(t, "passages");
    const jobId = await t.mutation(jobs.create, { ...scope(modelConfigId), total: 1 });
    await t.mutation(jobs.checkpoint, {
      jobId,
      next: passage.key,
      done: false,
      tokens: 1,
      vectors: [{ passageId: passage._id, contentHash: "synthetic old hash", vector: Array(1536).fill(0) }],
    });
    expect(await rows(t, "embeddings_1536")).toEqual([]);
    expect((await t.query(jobs.get, { jobId }))?.processed).toBe(0);
  });
});

describe("refusals", () => {
  test("a model that is retired or not allowlisted", async () => {
    const { t, modelConfigId } = await corpus("PSA-3");
    await t.run((ctx) => ctx.db.patch(modelConfigId, { status: "retired" }));
    await expect(t.action(jobs.start, scope(modelConfigId))).rejects.toThrow("retired");
    const unlisted = await t.run((ctx) =>
      ctx.db.insert("embeddingModels", {
        ...modelIdentity(),
        revision: "older-revision",
        routingKey: "embeddings_1536",
        status: "building",
      }),
    );
    await expect(t.action(jobs.start, scope(unlisted))).rejects.toThrow("not allowlisted");
    expect(requests).toEqual([]);
  });

  test("a translation without a recorded approval", async () => {
    const { t, modelConfigId } = await corpus();
    await expect(
      t.action(jobs.start, { ...scope(modelConfigId), translationCode: "ENGWEBP" }),
    ).rejects.toThrow("no recorded approval");
  });

  test("a missing API key fails the job without a request", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const { t, modelConfigId } = await corpus("PSA-3");
    const job = await run(t, scope(modelConfigId));
    expect(job).toMatchObject({ status: "failed", processed: 0 });
    expect(job.errorSummary).toContain("OPENAI_API_KEY is not set");
    expect(requests).toEqual([]);
  });
});

describe("marking a model ready", () => {
  test("happens only when every passage in scope has a current vector", async () => {
    const { t, modelConfigId } = await corpus("ROM-14");
    await run(t, scope(modelConfigId, ["verse"]));

    const partial = await t.action(coverage.markReady, scope(modelConfigId));
    expect(partial).toMatchObject({ ready: false, missing: 4 });
    expect((await rows(t, "embeddingModels"))[0].status).toBe("building");

    const verses = await t.action(coverage.markReady, scope(modelConfigId, ["verse"]));
    expect(verses).toMatchObject({ ready: true, passages: 23 });
    expect((await rows(t, "embeddingModels"))[0].status).toBe("ready");
  });

  test("never for an empty corpus", async () => {
    const { t, modelConfigId } = await corpus();
    expect(await t.action(coverage.markReady, scope(modelConfigId))).toMatchObject({
      ready: false,
      passages: 0,
    });
  });
});
