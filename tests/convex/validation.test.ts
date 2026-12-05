// Validating a target model before it is marked `ready` (plan section 10,
// steps 4 to 6): coverage, catch-up, and the evaluation set run on the target
// and on what search serves now. Passages come from the committed BSB
// fixture; vectors are made-up unit vectors, and OpenAI is faked: no request
// leaves the test.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ALLOWED_MODELS } from "../../convex/lib/embeddings/factory";
import { coverageGate, qualityGates, TOLERANCES } from "../../convex/lib/embeddings/gates";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import type {
  EvaluatedQuery,
  EvaluationQuery,
  EvaluationReport,
} from "../../convex/lib/search/evaluate";
import type { Summary } from "../../convex/lib/search/evaluation";
import { fixture } from "./fixtures";
import { type Backend, modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

const admin = internal.embeddingAdmin;
const migration = internal.embeddingMigration;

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
/** A text query that no keyword matches: only vectors can find its answer. */
const TEXT_QUERY = "zebra";

/** The evaluation set: one reference, and one question only vectors answer. */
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
    judgments: [{ reference: "Psalm 3:5", grade: 3 }],
  },
];
const DATASET = { version: "1", status: "draft", reviewedBy: null, reviewedOn: null };

/** Which passage each model places on the query's axis. */
let favored: Record<string, string>;
/** Passage keys by the text sent for them. */
let keyOfText: Map<string, string>;
/** Whether the fake refuses the target's query embeddings. */
let targetQueriesFail: boolean;
/** What the fake endpoint was asked, request by request. */
let requests: { model: string; input: string[] }[];

/**
 * A query points along `QUERY_AXIS`. So does the passage a model favors; every
 * other passage gets an axis of its own, far from the query.
 */
function fakeOpenAi() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    requests.push(body);
    const isQuery = body.input.length === 1 && body.input[0] === TEXT_QUERY;
    if (isQuery && targetQueriesFail && body.model === TARGET.model) {
      return new Response("synthetic error", { status: 400 });
    }
    const vectorFor = (input: string) => {
      if (input === TEXT_QUERY) return axis(QUERY_AXIS);
      const key = keyOfText.get(input);
      if (key === undefined) throw new Error(`Unexpected input: ${input.slice(0, 40)}`);
      if (key === favored[body.model]) return axis(QUERY_AXIS);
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
  favored = { [ACTIVE.model]: "PSA.3.5", [TARGET.model]: "PSA.3.5" };
  keyOfText = new Map();
  targetQueriesFail = false;
  requests = [];
  vi.useFakeTimers();
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  fakeOpenAi();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Psalm 3 in the BSB, before any model is active. */
async function corpus() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
  for (const passage of await rows(t, "passages")) keyOfText.set(passage.searchText, passage.key);
  await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
  return t;
}

async function backfill(t: Backend, model = TARGET, maxVectors?: number) {
  const started = await t.action(migration.startBackfill, {
    ...model,
    ...(maxVectors === undefined ? {} : { maxVectors }),
  });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  return started.modelConfigId;
}

/** Psalm 3 with the first model built over all of it and serving search. */
async function serving() {
  const t = await corpus();
  const activeId = await backfill(t, ACTIVE);
  // Activated as P3.4 would have: this file tests the target's gates.
  await t.run((ctx) => ctx.db.patch(activeId, { status: "ready" }));
  await t.mutation(internal.embeddingCutover.switchModel, {
    modelConfigId: activeId,
    expectedActiveModelConfigId: null,
  });
  return { t, activeId };
}

function validate(t: Backend, modelConfigId: Id<"embeddingModels">) {
  return t.action(migration.validate, { modelConfigId, dataset: DATASET, queries: QUERIES });
}

const status = async (t: Backend, id: Id<"embeddingModels">) =>
  (await t.run((ctx) => ctx.db.get(id)))!.status;

describe("validating a target", () => {
  test("marks it ready when every gate passes, leaving search on the active model", async () => {
    const { t, activeId } = await serving();
    const targetId = await backfill(t);
    const passages = (await rows(t, "passages")).length;

    const result = await validate(t, targetId);
    expect(result).toMatchObject({
      modelConfigId: targetId,
      baselineModelConfigId: activeId,
      passed: true,
      status: "ready",
      dataset: DATASET,
      coverage: { passages, current: passages },
      cost: { backfillTokens: passages * 10, queryTokens: { baseline: 10, target: 10 } },
    });
    expect(result.gates.map((gate) => [gate.gate, gate.passed])).toEqual([
      ["coverage", true],
      ["errors", true],
      ["references", true],
      ["recall", true],
      ["mrr", true],
      ["ndcg", true],
      ["duplicates", true],
      ["latency", true],
    ]);
    const { baseline, target } = result.evaluation!;
    expect(baseline.model).toMatchObject({ model: ACTIVE.model });
    expect(target.model).toMatchObject({ model: TARGET.model });
    expect(target.queries[1]).toMatchObject({ mode: "hybrid", reciprocalRank: 1 });
    expect(await status(t, targetId)).toBe("ready");

    const [config] = await rows(t, "searchConfig");
    expect(config.activeModelConfigId).toBe(activeId);
  });

  test("keeps it building when its results are worse than search's now", async () => {
    const { t } = await serving();
    favored[TARGET.model] = "PSA.3.8";
    const targetId = await backfill(t);

    const result = await validate(t, targetId);
    expect(result).toMatchObject({ passed: false, status: "building" });
    const mrr = result.gates.find((gate) => gate.gate === "mrr")!;
    expect(mrr.passed).toBe(false);
    expect(mrr.detail).toMatch(/against 1\.000 now \(at least 0\.980\)/);
    expect(result.evaluation!.target.queries[1].reciprocalRank).toBeLessThan(1);
    expect(await status(t, targetId)).toBe("building");
  });

  test("fails the errors gate when the target's query embeddings fail", async () => {
    const { t } = await serving();
    const targetId = await backfill(t);
    targetQueriesFail = true;

    const result = await validate(t, targetId);
    expect(result.passed).toBe(false);
    expect(result.gates.find((gate) => gate.gate === "errors")).toMatchObject({
      passed: false,
      detail: "1 of 1 text queries fell back to keyword search: question",
    });
    expect(result.evaluation!.target.queries[1].mode).toBe("keyword");
    expect(await status(t, targetId)).toBe("building");
  });

  test("never runs the set while coverage is incomplete", async () => {
    const { t } = await serving();
    const targetId = await backfill(t, TARGET, 3);
    const before = requests.length;

    const result = await validate(t, targetId);
    expect(result).toMatchObject({
      passed: false,
      status: "building",
      evaluation: null,
      cost: { queryTokens: null },
    });
    expect(result.gates).toEqual([
      expect.objectContaining({ gate: "coverage", passed: false }),
    ]);
    expect(result.coverage).toMatchObject({ current: 3 });
    expect(requests.length).toBe(before);
  });

  test("a passage changed since the backfill blocks it until a catch-up", async () => {
    const { t } = await serving();
    const targetId = await backfill(t);
    // The source changed after the backfill: the target's vector is now stale.
    const changed = (await rows(t, "passages")).find((row) => row.key === "PSA.3.2")!;
    await t.run((ctx) => ctx.db.patch(changed._id, { contentHash: "changed-at-the-source" }));

    const stale = await validate(t, targetId);
    expect(stale).toMatchObject({ passed: false, coverage: { stale: 1, examples: ["PSA.3.2"] } });

    // Catch-up: the same backfill again embeds only what changed.
    const sentBefore = requests.flatMap((request) => request.input).length;
    await backfill(t);
    expect(requests.flatMap((request) => request.input).length - sentBefore).toBe(1);
    expect(await validate(t, targetId)).toMatchObject({ passed: true, status: "ready" });
  });

  test("compares the first model with keyword search alone", async () => {
    const t = await corpus();
    const modelId = await backfill(t, ACTIVE);

    const result = await validate(t, modelId);
    expect(result).toMatchObject({ baselineModelConfigId: null, passed: true, status: "ready" });
    expect(result.evaluation!.baseline).toMatchObject({ model: null, queryTokens: 0 });
    expect(result.evaluation!.baseline.queries[1]).toMatchObject({ mode: "keyword", returned: 0 });
    expect(result.gates.find((gate) => gate.gate === "latency")!.detail).toContain("not gated");
    const [config] = await rows(t, "searchConfig");
    expect(config.activeModelConfigId).toBeUndefined();
  });

  test("refuses the active model, a retired one and one with a job running", async () => {
    const { t, activeId } = await serving();
    await expect(validate(t, activeId)).rejects.toThrow("already serves search");

    const started = await t.action(migration.startBackfill, TARGET);
    await expect(validate(t, started.modelConfigId)).rejects.toThrow("has a job running");
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    await t.run((ctx) => ctx.db.patch(started.modelConfigId, { status: "retired" }));
    await expect(validate(t, started.modelConfigId)).rejects.toThrow("retired");
  });

  test("does not mark it ready if search changed models meanwhile", async () => {
    const { t } = await serving();
    const targetId = await backfill(t);
    await expect(
      t.mutation(migration.setReady, { modelConfigId: targetId, baselineModelConfigId: null }),
    ).rejects.toThrow("Search changed models during validation");
    expect(await status(t, targetId)).toBe("building");
  });
});

describe("the gates", () => {
  const coverage = { passages: 10, current: 10, stale: 0, missing: 0, examples: [] };

  test("coverage passes only when every passage is current, and never when empty", () => {
    expect(coverageGate(coverage)).toMatchObject({ passed: true });
    expect(coverageGate({ ...coverage, passages: 0, current: 0 })).toMatchObject({
      passed: false,
    });
    expect(
      coverageGate({ ...coverage, current: 7, stale: 1, missing: 2, examples: ["PSA.3.2"] }),
    ).toEqual({
      gate: "coverage",
      passed: false,
      detail: "7 of 10 passages are current; 1 stale, 2 missing (PSA.3.2)",
    });
  });

  const summary: Summary = {
    queries: 2,
    recallAt10: 0.5,
    mrr: 0.6,
    ndcgAt10: 0.4,
    duplicateRate: 0.1,
    latencyMs: { p50: 100, p95: 200 },
    noJudgmentsWithResults: 0,
  };
  const reference = {
    id: "reference",
    category: "reference",
    kind: "results",
    mode: "reference",
    reciprocalRank: 1,
  } as EvaluatedQuery;
  const question = {
    id: "question",
    category: "question",
    kind: "results",
    mode: "hybrid",
  } as EvaluatedQuery;
  const model = {
    provider: "openai",
    model: "m",
    revision: "r",
    preprocessingVersion: "1",
  };
  function report(
    changes: Partial<Summary> = {},
    queries: EvaluatedQuery[] = [reference, question],
    withModel: EvaluationReport["model"] = model,
  ): EvaluationReport {
    return {
      rankingVersion: "1",
      model: withModel,
      modes: {},
      summary: { ...summary, ...changes },
      byCategory: {},
      queryTokens: 0,
      queries,
    };
  }
  const failed = (baseline: EvaluationReport, target: EvaluationReport) =>
    qualityGates(baseline, target)
      .filter((gate) => !gate.passed)
      .map((gate) => gate.gate);

  test("quality may fall by the tolerance, and no further", () => {
    const slack = TOLERANCES.quality;
    expect(
      failed(
        report(),
        report({ recallAt10: 0.5 - slack + 0.001, mrr: 0.6 - slack, ndcgAt10: 0.4 }),
      ),
    ).toEqual([]);
    expect(failed(report(), report({ recallAt10: 0.47, mrr: 0.5, ndcgAt10: 0.9 }))).toEqual([
      "recall",
      "mrr",
    ]);
    expect(failed(report(), report({ ndcgAt10: null }))).toEqual(["ndcg"]);
  });

  test("duplicates may rise by the tolerance, and no further", () => {
    expect(failed(report(), report({ duplicateRate: 0.12 }))).toEqual([]);
    expect(failed(report(), report({ duplicateRate: 0.13 }))).toEqual(["duplicates"]);
  });

  test("p95 latency may grow by half against an active model, and is only reported against keyword search", () => {
    expect(failed(report(), report({ latencyMs: { p50: 1, p95: 300 } }))).toEqual([]);
    expect(failed(report(), report({ latencyMs: { p50: 1, p95: 301 } }))).toEqual(["latency"]);
    const keyword = report({}, undefined, null);
    expect(failed(keyword, report({ latencyMs: { p50: 1, p95: 900 } }))).toEqual([]);
  });

  test("references must resolve first, and the set must have some", () => {
    const missed = { ...reference, reciprocalRank: 0.5 };
    expect(failed(report(), report({}, [missed, question]))).toEqual(["references"]);
    expect(failed(report(), report({}, [question]))).toEqual(["references"]);
  });

  test("a text query that fell back to keyword search is an error", () => {
    const degraded = { ...question, mode: "keyword" } as EvaluatedQuery;
    expect(failed(report(), report({}, [reference, degraded]))).toEqual(["errors"]);
  });
});
