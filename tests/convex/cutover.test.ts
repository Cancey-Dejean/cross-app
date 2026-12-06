// Activating a validated model, rolling back, and deleting an old model's
// vectors (plan section 10, steps 7 to 9). Passages come from the committed
// BSB fixture; vectors are made-up unit vectors, and OpenAI is faked: no
// request leaves the test. Each model places a different passage on the
// query's axis, so the first result shows which model search used.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { searchCorpus } from "../../convex/lib/embeddings/coverage";
import { ALLOWED_MODELS } from "../../convex/lib/embeddings/factory";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import type { EvaluationQuery } from "../../convex/lib/search/evaluate";
import { fixture } from "./fixtures";
import { type Backend, modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

const admin = internal.embeddingAdmin;
const migration = internal.embeddingMigration;
const cutover = internal.embeddingCutover;

function identity(model: string) {
  const found = ALLOWED_MODELS.find((allowed) => allowed.model === model);
  if (!found) throw new Error(`${model} is not allowlisted`);
  const { provider, dimensions, revision, preprocessingVersion } = found;
  return { provider, model, dimensions, revision, preprocessingVersion };
}
const OLD = modelIdentity();
const NEW = identity("text-embedding-3-large");

/** Which passage each model places on the query's axis. */
const FAVORED = { [OLD.model]: "PSA.3.5", [NEW.model]: "PSA.3.6" };

/** A unit vector of 1,536 numbers pointing along one axis. */
function axis(index: number) {
  return Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0));
}
const QUERY_AXIS = 7;
/** A text query that no keyword matches: only vectors can find its answer. */
const TEXT_QUERY = "zebra";

const QUERIES: EvaluationQuery[] = [
  {
    id: "reference",
    category: "reference",
    query: "Psalm 3:1",
    judgments: [{ reference: "Psalm 3:1", grade: 3 }],
  },
  {
    id: "question",
    category: "question",
    query: TEXT_QUERY,
    // Both models' favorites are judged relevant, so the target passes.
    judgments: [
      { reference: "Psalm 3:5", grade: 3 },
      { reference: "Psalm 3:6", grade: 3 },
    ],
  },
];
const DATASET = { version: "1", status: "draft", reviewedBy: null, reviewedOn: null };

/** Passage keys by the text sent for them. */
let keyOfText: Map<string, string>;

function fakeOpenAi() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    const vectorFor = (input: string) => {
      if (input === TEXT_QUERY) return axis(QUERY_AXIS);
      const key = keyOfText.get(input);
      if (key === undefined) throw new Error(`Unexpected input: ${input.slice(0, 40)}`);
      if (key === FAVORED[body.model]) return axis(QUERY_AXIS);
      return axis(100 + [...keyOfText.values()].indexOf(key));
    };
    return new Response(
      JSON.stringify({
        object: "list",
        model: body.model,
        data: body.input.map((input, index) => ({
          object: "embedding",
          index,
          embedding: vectorFor(input),
        })),
        usage: { prompt_tokens: body.input.length * 10, total_tokens: body.input.length * 10 },
      }),
    );
  });
}

beforeEach(() => {
  keyOfText = new Map();
  vi.useFakeTimers();
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  fakeOpenAi();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function backfill(t: Backend, model = NEW) {
  const started = await t.action(migration.startBackfill, model);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return started.modelConfigId;
}

/** Re-embeds stale and missing passages for any model, the active one included. */
async function catchUp(t: Backend, modelConfigId: Id<"embeddingModels">) {
  await t.action(internal.embeddingJobs.start, searchCorpus(modelConfigId));
  await t.finishAllScheduledFunctions(vi.runAllTimers);
}

/** Psalm 3 in the BSB, with the old model built over all of it and serving search. */
async function serving() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
  for (const passage of await rows(t, "passages")) keyOfText.set(passage.searchText, passage.key);
  await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
  const oldId = await backfill(t, OLD);
  // Activated as P3.4 would have: this file tests the next model's cutover.
  await t.run((ctx) => ctx.db.patch(oldId, { status: "ready" }));
  await t.mutation(cutover.switchModel, { modelConfigId: oldId, expectedActiveModelConfigId: null });
  return { t, oldId };
}

/** Serving the old model, with the new one backfilled and validated. */
async function validated() {
  const { t, oldId } = await serving();
  const newId = await backfill(t);
  const validation = await t.action(migration.validate, {
    modelConfigId: newId,
    dataset: DATASET,
    queries: QUERIES,
  });
  expect(validation).toMatchObject({ passed: true, status: "ready" });
  return { t, oldId, newId };
}

/** The model search uses now and the rollback target. */
async function config(t: Backend) {
  const [found] = await rows(t, "searchConfig");
  return {
    active: found.activeModelConfigId ?? null,
    previous: found.previousModelConfigId ?? null,
  };
}

/** The passage search puts first for the text query: which model answered. */
async function firstResult(t: Backend) {
  const ranked = await t.action(internal.search.ranked, { query: TEXT_QUERY, filters: {} });
  expect(ranked.mode).toBe("hybrid");
  return ranked.results[0].key;
}

/** Makes a passage's vectors stale, as a change at the source would. */
async function changeAtSource(t: Backend, key: string) {
  const passage = (await rows(t, "passages")).find((row) => row.key === key)!;
  await t.run((ctx) => ctx.db.patch(passage._id, { contentHash: `changed-${key}` }));
}

const status = async (t: Backend, id: Id<"embeddingModels">) =>
  (await t.run((ctx) => ctx.db.get(id)))!.status;

async function count(
  t: Backend,
  table: "embeddings_1536" | "embeddingRecords",
  modelConfigId: Id<"embeddingModels">,
) {
  return (await rows(t, table)).filter((row) => row.modelConfigId === modelConfigId).length;
}

describe("activation", () => {
  test("switches search to the validated model and keeps the old one for rollback", async () => {
    const { t, oldId, newId } = await validated();
    expect(await firstResult(t)).toBe("PSA.3.5");
    const passages = (await rows(t, "passages")).length;

    const result = await t.action(cutover.activate, { modelConfigId: newId });
    expect(result).toMatchObject({
      modelConfigId: newId,
      replacedModelConfigId: oldId,
      switched: true,
      coverage: { passages, current: passages },
      gate: { gate: "coverage", passed: true },
    });
    expect(await config(t)).toEqual({ active: newId, previous: oldId });
    expect(await firstResult(t)).toBe("PSA.3.6");
    // Both stay ready, and the old model keeps its vectors.
    expect(await status(t, oldId)).toBe("ready");
    expect(await count(t, "embeddings_1536", oldId)).toBe(passages);
  });

  test("checks coverage again: a passage changed since validation blocks it", async () => {
    const { t, oldId, newId } = await validated();
    await changeAtSource(t, "PSA.3.2");

    const blocked = await t.action(cutover.activate, { modelConfigId: newId });
    expect(blocked).toMatchObject({
      switched: false,
      coverage: { stale: 1, examples: ["PSA.3.2"] },
      gate: { passed: false },
    });
    expect(await config(t)).toEqual({ active: oldId, previous: null });

    // A catch-up embeds the changed passage, and activation goes ahead.
    await backfill(t);
    expect(await t.action(cutover.activate, { modelConfigId: newId })).toMatchObject({
      switched: true,
    });
    expect(await config(t)).toEqual({ active: newId, previous: oldId });
  });

  test("the first model replaces keyword search, with nothing to roll back to", async () => {
    const t = testBackend();
    await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
    await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
    for (const passage of await rows(t, "passages")) keyOfText.set(passage.searchText, passage.key);
    await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
    const firstId = await backfill(t, OLD);
    await t.run((ctx) => ctx.db.patch(firstId, { status: "ready" }));

    const result = await t.action(cutover.activate, { modelConfigId: firstId });
    expect(result).toMatchObject({ switched: true, replacedModelConfigId: null });
    expect(await config(t)).toEqual({ active: firstId, previous: null });
    await expect(t.action(cutover.rollback, {})).rejects.toThrow("no previous model");
  });

  test("refuses a model that is building, active, retired or being embedded", async () => {
    const { t, oldId } = await serving();
    const newId = await backfill(t);
    const activate = (modelConfigId: Id<"embeddingModels">) =>
      t.action(cutover.activate, { modelConfigId });

    await expect(activate(newId)).rejects.toThrow("building, not ready");
    await expect(activate(oldId)).rejects.toThrow("already serves search");

    await t.run((ctx) => ctx.db.patch(newId, { status: "ready" }));
    const [job] = await rows(t, "embeddingJobs").then((jobs) =>
      jobs.filter((row) => row.modelConfigId === newId),
    );
    await t.run((ctx) => ctx.db.patch(job._id, { status: "running" }));
    await expect(activate(newId)).rejects.toThrow("has a job running");

    await t.run((ctx) => ctx.db.patch(job._id, { status: "completed" }));
    await t.mutation(cutover.retire, { modelConfigId: newId });
    await expect(activate(newId)).rejects.toThrow("retired, not ready");
    expect(await config(t)).toEqual({ active: oldId, previous: null });
  });

  test("the switch refuses if search changed models since the checks", async () => {
    const { t, oldId, newId } = await validated();
    await expect(
      t.mutation(cutover.switchModel, { modelConfigId: newId, expectedActiveModelConfigId: null }),
    ).rejects.toThrow("Search changed models meanwhile");
    expect(await config(t)).toEqual({ active: oldId, previous: null });
  });
});

describe("rollback", () => {
  test("restores the model activation replaced, and can itself be undone", async () => {
    const { t, oldId, newId } = await validated();
    await t.action(cutover.activate, { modelConfigId: newId });

    const back = await t.action(cutover.rollback, {});
    expect(back).toMatchObject({
      modelConfigId: oldId,
      replacedModelConfigId: newId,
      switched: true,
    });
    expect(await config(t)).toEqual({ active: oldId, previous: newId });
    expect(await firstResult(t)).toBe("PSA.3.5");

    // Rolling back again returns to the new model.
    await t.action(cutover.rollback, {});
    expect(await config(t)).toEqual({ active: newId, previous: oldId });
    expect(await firstResult(t)).toBe("PSA.3.6");
  });

  test("refuses an incomplete model unless told to go ahead", async () => {
    const { t, oldId, newId } = await validated();
    await t.action(cutover.activate, { modelConfigId: newId });
    // The source changed after activation; only the active model was caught up.
    await changeAtSource(t, "PSA.3.2");
    await catchUp(t, newId);

    const refused = await t.action(cutover.rollback, {});
    expect(refused).toMatchObject({
      modelConfigId: oldId,
      switched: false,
      coverage: { stale: 1, examples: ["PSA.3.2"] },
    });
    expect(await config(t)).toEqual({ active: newId, previous: oldId });

    const forced = await t.action(cutover.rollback, { allowIncomplete: true });
    expect(forced).toMatchObject({ switched: true, coverage: { stale: 1 } });
    expect(await config(t)).toEqual({ active: oldId, previous: newId });
    expect(await firstResult(t)).toBe("PSA.3.5");

    // A catch-up of the old model makes it complete again.
    await catchUp(t, oldId);
    const coverage = await t.action(migration.status, { modelConfigId: oldId });
    expect(coverage.coverage).toMatchObject({ stale: 0, missing: 0 });
  });

  test("needs a model serving search", async () => {
    const t = testBackend();
    await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
    await expect(t.action(cutover.rollback, {})).rejects.toThrow("No model serves search");
  });
});

describe("retiring and cleanup", () => {
  test("refuses the active model, and the rollback target unless rollback is given up", async () => {
    const { t, oldId, newId } = await validated();
    await t.action(cutover.activate, { modelConfigId: newId });

    await expect(t.mutation(cutover.retire, { modelConfigId: newId })).rejects.toThrow(
      "serves search",
    );
    await expect(t.mutation(cutover.retire, { modelConfigId: oldId })).rejects.toThrow(
      "rollback target",
    );
    expect(await status(t, oldId)).toBe("ready");

    await t.mutation(cutover.retire, { modelConfigId: oldId, endRollback: true });
    expect(await status(t, oldId)).toBe("retired");
    expect(await config(t)).toEqual({ active: newId, previous: null });
    await expect(t.action(cutover.rollback, {})).rejects.toThrow("no previous model");
    // Retiring deletes nothing.
    expect(await count(t, "embeddings_1536", oldId)).toBeGreaterThan(0);
  });

  test("refuses a model with a job running", async () => {
    const { t } = await serving();
    const newId = await backfill(t);
    const [job] = (await rows(t, "embeddingJobs")).filter((row) => row.modelConfigId === newId);
    await t.run((ctx) => ctx.db.patch(job._id, { status: "pending" }));
    await expect(t.mutation(cutover.retire, { modelConfigId: newId })).rejects.toThrow(
      "has a job running",
    );
  });

  test("cleanup deletes only a retired model's vectors, batch by batch", async () => {
    const { t, oldId, newId } = await validated();
    await t.action(cutover.activate, { modelConfigId: newId });
    const passages = await rows(t, "passages");
    // More rows than one batch, so the cleanup has to carry on.
    await t.run(async (ctx) => {
      for (let i = 0; i < 300; i++) {
        const passage = passages[i % passages.length];
        await ctx.db.insert("embeddingRecords", {
          passageId: passage._id,
          modelConfigId: oldId,
          contentHash: passage.contentHash,
        });
      }
    });

    await expect(t.mutation(cutover.cleanup, { modelConfigId: oldId })).rejects.toThrow(
      "retire it first",
    );
    await t.mutation(cutover.retire, { modelConfigId: oldId, endRollback: true });

    const first = await t.mutation(cutover.cleanup, { modelConfigId: oldId });
    expect(first).toEqual({ vectors: passages.length, records: 128, more: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await count(t, "embeddings_1536", oldId)).toBe(0);
    expect(await count(t, "embeddingRecords", oldId)).toBe(0);
    expect(await count(t, "embeddings_1536", newId)).toBe(passages.length);
    expect(await count(t, "embeddingRecords", newId)).toBe(passages.length);
    // The model's record and its jobs stay, as history.
    expect(await status(t, oldId)).toBe("retired");
    expect((await rows(t, "embeddingJobs")).some((job) => job.modelConfigId === oldId)).toBe(
      true,
    );
    // Search is unaffected.
    expect(await firstResult(t)).toBe("PSA.3.6");
    // A retired model cannot be built again.
    await expect(backfill(t, OLD)).rejects.toThrow("retired");
  });
});
