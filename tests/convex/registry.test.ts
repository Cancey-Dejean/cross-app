// The model registry, the active-model setting and model-pinned vector search.
// Records are placeholders. No test data is scripture.
import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { modelIdentity, rows, seed, type Backend } from "./seed";
import { testBackend } from "./setup";

const admin = internal.embeddingAdmin;
const search = internal.embeddingSearch;
const cutover = internal.embeddingCutover;

/** A unit vector of 1,536 numbers pointing along one axis. */
function axis(index: number) {
  return Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0));
}

/**
 * A model configuration that is not on the allowlist, written directly, as an
 * older revision would be after the allowlist moved on.
 */
function insertUnlistedModel(t: Backend, status: "building" | "ready" = "ready") {
  return t.run((ctx) =>
    ctx.db.insert("embeddingModels", {
      ...modelIdentity(),
      revision: "older-revision",
      routingKey: "embeddings_1536",
      status,
    }),
  );
}

function setStatus(t: Backend, id: Id<"embeddingModels">, status: "ready" | "retired") {
  return t.run((ctx) => ctx.db.patch(id, { status }));
}

describe("registration", () => {
  test("registers an allowlisted model as building, once", async () => {
    const t = testBackend();
    const first = await t.mutation(admin.registerModel, modelIdentity());
    const again = await t.mutation(admin.registerModel, modelIdentity());
    expect(again).toBe(first);
    const models = await rows(t, "embeddingModels");
    expect(models).toHaveLength(1);
    expect(models[0]).toMatchObject({ status: "building", routingKey: "embeddings_1536" });
  });

  test.each([
    ["provider", { provider: "test" }],
    ["revision", { revision: "other" }],
    ["dimensions", { dimensions: 768 }],
  ])("refuses a model with another %s", async (_, change) => {
    const t = testBackend();
    await expect(
      t.mutation(admin.registerModel, { ...modelIdentity(), ...change }),
    ).rejects.toThrow("not allowlisted");
    expect(await rows(t, "embeddingModels")).toHaveLength(0);
  });
});

describe("vector writes", () => {
  test("are refused for a retired model", async () => {
    const t = testBackend();
    const { passageId, modelConfigId } = await seed(t);
    await setStatus(t, modelConfigId, "retired");
    await expect(
      t.mutation(admin.upsertEmbedding1536, {
        passageId,
        modelConfigId,
        contentHash: "hash-1",
        vector: axis(0),
      }),
    ).rejects.toThrow("retired");
  });

  test("are refused for a model no longer on the allowlist", async () => {
    const t = testBackend();
    const { passageId } = await seed(t);
    const unlisted = await insertUnlistedModel(t, "building");
    await expect(
      t.mutation(admin.upsertEmbedding1536, {
        passageId,
        modelConfigId: unlisted,
        contentHash: "hash-1",
        vector: axis(0),
      }),
    ).rejects.toThrow("not allowlisted");
    expect(await rows(t, "embeddings_1536")).toHaveLength(0);
  });
});

describe("activation", () => {
  async function setUp() {
    const t = testBackend();
    const modelConfigId = await t.mutation(admin.registerModel, modelIdentity());
    await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
    return { t, modelConfigId };
  }

  test("no model is active at first", async () => {
    const { t } = await setUp();
    expect(await t.query(search.activeModel, {})).toBeNull();
  });

  test("a building model cannot be activated", async () => {
    const { t, modelConfigId } = await setUp();
    await expect(
      t.mutation(cutover.switchModel, { modelConfigId, expectedActiveModelConfigId: null }),
    ).rejects.toThrow("building, not ready");
    expect(await t.query(search.activeModel, {})).toBeNull();
  });

  test("needs the search settings to exist", async () => {
    const t = testBackend();
    const modelConfigId = await t.mutation(admin.registerModel, modelIdentity());
    await setStatus(t, modelConfigId, "ready");
    await expect(
      t.mutation(cutover.switchModel, { modelConfigId, expectedActiveModelConfigId: null }),
    ).rejects.toThrow("Search settings do not exist");
  });

  test("a ready model becomes active and keeps the one it replaced", async () => {
    const { t, modelConfigId } = await setUp();
    const older = await insertUnlistedModel(t);
    await t.run(async (ctx) => {
      const config = await ctx.db.query("searchConfig").unique();
      await ctx.db.patch(config!._id, { activeModelConfigId: older });
    });
    await setStatus(t, modelConfigId, "ready");

    await t.mutation(cutover.switchModel, {
      modelConfigId,
      expectedActiveModelConfigId: older,
    });
    // Switching to the active model changes nothing.
    await t.mutation(cutover.switchModel, {
      modelConfigId,
      expectedActiveModelConfigId: modelConfigId,
    });

    const [config] = await rows(t, "searchConfig");
    expect(config.activeModelConfigId).toBe(modelConfigId);
    expect(config.previousModelConfigId).toBe(older);
    expect((await t.query(search.activeModel, {}))?._id).toBe(modelConfigId);
  });

  test("a model that is not allowlisted cannot be activated", async () => {
    const { t } = await setUp();
    const unlisted = await insertUnlistedModel(t);
    await expect(
      t.mutation(cutover.switchModel, {
        modelConfigId: unlisted,
        expectedActiveModelConfigId: null,
      }),
    ).rejects.toThrow("not allowlisted");
  });
});

describe("vector search", () => {
  /**
   * One passage with a vector from the allowlisted model, and a vector from
   * another model that matches the query exactly.
   */
  async function twoModels() {
    const t = testBackend();
    const { passageId, modelConfigId } = await seed(t);
    const ours = await t.mutation(admin.upsertEmbedding1536, {
      passageId,
      modelConfigId,
      contentHash: "hash-1",
      vector: axis(0),
    });
    const otherModel = await insertUnlistedModel(t);
    const theirs = await t.run((ctx) =>
      ctx.db.insert("embeddings_1536", {
        passageId,
        modelConfigId: otherModel,
        contentHash: "hash-1",
        vector: axis(1),
      }),
    );
    return { t, passageId, modelConfigId, otherModel, ours, theirs };
  }

  test("returns only the named model's vectors, even when another model's match better", async () => {
    const { t, passageId, modelConfigId, ours } = await twoModels();
    const hits = await t.action(search.nearest, {
      modelConfigId,
      vector: axis(1),
      // One result: without the filter, the other model's exact match would
      // take it, and nothing would be left once that match was dropped.
      limit: 1,
    });
    expect(hits).toEqual([{ embeddingId: ours, passageId, score: expect.any(Number) }]);
  });

  test("finds the named model's best match", async () => {
    const { t, modelConfigId, ours } = await twoModels();
    const hits = await t.action(search.nearest, {
      modelConfigId,
      vector: axis(0),
      limit: 1,
    });
    expect(hits.map((hit) => hit.embeddingId)).toEqual([ours]);
    expect(hits[0].score).toBeCloseTo(1);
  });

  test("refuses to search a model that is not allowlisted", async () => {
    const { t, otherModel } = await twoModels();
    await expect(
      t.action(search.nearest, { modelConfigId: otherModel, vector: axis(1), limit: 10 }),
    ).rejects.toThrow("not allowlisted");
  });

  test.each([
    ["a query vector of another length", axis(0).slice(1), 10, "1536 finite numbers"],
    ["no results", axis(0), 0, "1 to 256"],
    ["too many results", axis(0), 257, "1 to 256"],
  ])("refuses %s", async (_, vector, limit, message) => {
    const { t, modelConfigId } = await twoModels();
    await expect(
      t.action(search.nearest, { modelConfigId, vector, limit }),
    ).rejects.toThrow(message);
  });

  test("drops a result from another model when reading passages", async () => {
    const { t, modelConfigId, theirs } = await twoModels();
    const hits = await t.query(search.hits, {
      modelConfigId,
      results: [{ _id: theirs, _score: 1 }],
    });
    expect(hits).toEqual([]);
  });
});
