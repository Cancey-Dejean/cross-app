// Keyword and vector retrieval with filters. Passages come from the committed
// fixtures; vectors are made-up unit vectors, and OpenAI is faked.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import { keywordText } from "../../convex/lib/search/corpus";
import { scopeOf } from "../../convex/lib/search/filters";
import { fixture } from "./fixtures";
import { type Backend, modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

/** A unit vector of 1,536 numbers pointing along one axis. */
function axis(index: number) {
  return Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0));
}

/** The axis the fake returns for the next query, and the texts it was sent. */
let queryAxis = 0;
let sent: string[] = [];

function fakeOpenAi() {
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url !== OPENAI_EMBEDDINGS_URL) return new Response("unexpected", { status: 404 });
    const body = JSON.parse(String(init.body)) as { model: string; input: string[] };
    sent.push(...body.input);
    return new Response(
      JSON.stringify({
        object: "list",
        model: body.model,
        data: [{ object: "embedding", index: 0, embedding: axis(queryAxis) }],
        usage: { prompt_tokens: 3, total_tokens: 3 },
      }),
    );
  });
}

beforeEach(() => {
  queryAxis = 0;
  sent = [];
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  fakeOpenAi();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Mark 7 and Acts 10 (New Testament) and Psalm 3 (Old), all in the BSB. */
async function corpus() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  for (const name of ["MRK-7", "ACT-10", "PSA-3"]) {
    await t.mutation(internal.ingestion.chapter, fixture("BSB", name));
  }
  return t;
}

async function passage(t: Backend, key: string) {
  const found = (await rows(t, "passages")).find((row) => row.key === key);
  if (!found) throw new Error(`No passage ${key}`);
  return found;
}

/** An active, ready model with vectors for the given passages. */
async function activeModel(t: Backend, vectors: Record<string, number>) {
  const admin = internal.embeddingAdmin;
  const modelConfigId = await t.mutation(admin.registerModel, modelIdentity());
  for (const [key, index] of Object.entries(vectors)) {
    const row = await passage(t, key);
    await t.mutation(admin.upsertEmbedding1536, {
      passageId: row._id,
      modelConfigId,
      contentHash: row.contentHash,
      vector: axis(index),
    });
  }
  await t.run((ctx) => ctx.db.patch(modelConfigId, { status: "ready" }));
  await t.mutation(admin.ensureSearchConfig, { rankingConfigVersion: "test" });
  await t.mutation(admin.activateModel, { modelConfigId });
  return modelConfigId;
}

function candidates(
  t: Backend,
  query: string,
  filters: { testament?: "old" | "new"; bookKey?: string } = {},
  limit?: number,
) {
  return t.action(internal.search.candidates, { query, filters, limit });
}

async function booksOf(t: Backend, passageIds: Id<"passages">[]) {
  const all = await rows(t, "passages");
  return new Set(passageIds.map((id) => all.find((row) => row._id === id)?.bookKey));
}

describe("filter fields", () => {
  test("every passage is written with its book and testament", async () => {
    const t = await corpus();
    const all = await rows(t, "passages");
    expect(all.length).toBeGreaterThan(0);
    for (const row of all) {
      const bookKey = row.key.split(".")[0];
      expect(row).toMatchObject({ bookKey, testament: bookKey === "PSA" ? "old" : "new" });
    }
  });

  test("every vector is written with scopes that name its model", async () => {
    const t = await corpus();
    const modelConfigId = await activeModel(t, { "MRK.7.6": 0 });
    const [vector] = await rows(t, "embeddings_1536");
    expect(vector).toMatchObject({
      bookScope: `${modelConfigId}:MRK`,
      testamentScope: `${modelConfigId}:new`,
    });
  });

  test("a passage cannot span two books", async () => {
    const t = await corpus();
    const mark = await passage(t, "MRK.7.6");
    const psalm = await passage(t, "PSA.3.1");
    await expect(
      t.mutation(internal.scriptures.upsertPassage, {
        key: "MRK.7.6-PSA.3.1",
        kind: "context",
        translationId: mark.translationId,
        startVerseKey: "MRK.7.6",
        endVerseKey: "PSA.3.1",
        verseIds: [...mark.verseIds, ...psalm.verseIds],
        searchText: "made-up",
        contentHash: "made-up",
        chunkingVersion: "test",
      }),
    ).rejects.toThrow("all be in one book");
  });
});

describe("filters", () => {
  test.each([
    [{}, {}],
    [{ testament: "old" as const }, { testament: "old" }],
    [{ bookKey: "MRK" }, { bookKey: "MRK", testament: "new" }],
    [{ bookKey: "MRK", testament: "new" as const }, { bookKey: "MRK", testament: "new" }],
    [{ bookKey: "MRK", testament: "old" as const }, null],
  ])("%j searches %j", (filters, scope) => {
    expect(scopeOf(filters)).toEqual(scope);
  });

  test("an unknown book is refused", () => {
    expect(() => scopeOf({ bookKey: "XYZ" })).toThrow('No book has the code "XYZ"');
  });
});

describe("keyword candidates", () => {
  test("come from every book without a filter", async () => {
    const t = await corpus();
    const { keyword } = await candidates(t, "lord");
    expect(await booksOf(t, keyword)).toEqual(new Set(["MRK", "ACT", "PSA"]));
  });

  test.each([
    [{ bookKey: "MRK" }, ["MRK"]],
    [{ testament: "new" as const }, ["MRK", "ACT"]],
    [{ testament: "old" as const }, ["PSA"]],
  ])("stay within %j", async (filters, books) => {
    const t = await corpus();
    const { keyword } = await candidates(t, "lord", filters);
    expect(await booksOf(t, keyword)).toEqual(new Set(books));
  });

  test("stop at the limit", async () => {
    const t = await corpus();
    const { keyword } = await candidates(t, "lord", {}, 2);
    expect(keyword).toHaveLength(2);
  });

  test("use the first 16 words of a long query", () => {
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
    expect(keywordText(words.join(" "))).toBe(words.slice(0, 16).join(" "));
  });
});

describe("vector candidates", () => {
  test("come from the active model, with the tokens billed", async () => {
    const t = await corpus();
    const modelConfigId = await activeModel(t, { "MRK.7.6": 0, "PSA.3.1": 1 });
    queryAxis = 1;
    const { vector } = await candidates(t, "  what  does it say ");
    expect(sent).toEqual(["what does it say"]);
    expect(vector).toMatchObject({ status: "ok", modelConfigId, tokens: 3 });
    expect(vector.status === "ok" && vector.hits[0].passageId).toBe(
      (await passage(t, "PSA.3.1"))._id,
    );
  });

  test.each([
    ["a book", { bookKey: "MRK" }],
    ["a testament", { testament: "new" as const }],
  ])("stay within %s even when another passage matches better", async (_, filters) => {
    const t = await corpus();
    await activeModel(t, { "MRK.7.6": 0, "PSA.3.1": 1 });
    queryAxis = 1;
    // One result: filtering after the search would leave nothing.
    const { vector } = await candidates(t, "a question", filters, 1);
    expect(vector.status === "ok" && vector.hits.map((hit) => hit.passageId)).toEqual([
      (await passage(t, "MRK.7.6"))._id,
    ]);
  });

  test("are missing, not wrong, before a model is active", async () => {
    const t = await corpus();
    const result = await candidates(t, "lord");
    expect(result.vector).toEqual({ status: "unavailable", reason: "no-active-model" });
    expect(result.keyword.length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
  });

  test.each([
    ["the key is missing", () => vi.stubEnv("OPENAI_API_KEY", "")],
    [
      "the provider refuses the request",
      () => vi.stubGlobal("fetch", async () => new Response("synthetic error", { status: 400 })),
    ],
  ])("leave keyword candidates when %s", async (_, breakProvider) => {
    const t = await corpus();
    await activeModel(t, { "MRK.7.6": 0 });
    breakProvider();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await candidates(t, "lord private question");
    expect(result.vector).toEqual({ status: "unavailable", reason: "embedding-failed" });
    expect(result.keyword.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0][0])).not.toContain("private question");
  });
});

describe("requests", () => {
  test("filters that contradict each other find nothing and send nothing", async () => {
    const t = await corpus();
    const modelConfigId = await activeModel(t, { "MRK.7.6": 0 });
    const result = await candidates(t, "lord", { bookKey: "MRK", testament: "old" });
    expect(result).toEqual({
      keyword: [],
      vector: { status: "ok", modelConfigId, tokens: 0, hits: [] },
    });
    expect(sent).toEqual([]);
  });

  test.each([
    ["a query checkQuery refuses", "a", undefined, "Type at least 2 characters"],
    ["too many candidates", "lord", 257, "Ask for 1 to 256 candidates"],
  ])("refuse %s", async (_, query, limit, message) => {
    const t = await corpus();
    await expect(candidates(t, query, {}, limit)).rejects.toThrow(message);
  });
});

describe("backfill", () => {
  test("adds the filter fields to rows written without them, once", async () => {
    const t = await corpus();
    const modelConfigId = await activeModel(t, { "MRK.7.6": 0 });
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("passages").collect()) {
        await ctx.db.patch(row._id, { bookKey: undefined, testament: undefined });
      }
      for (const row of await ctx.db.query("embeddings_1536").collect()) {
        await ctx.db.patch(row._id, { bookScope: undefined, testamentScope: undefined });
      }
    });

    const backfill = internal.searchFilters.backfill;
    const passages = await t.mutation(backfill, { table: "passages" });
    const vectors = await t.mutation(backfill, { table: "embeddings_1536" });
    expect(passages).toMatchObject({ done: true });
    expect(passages.patched).toBe((await rows(t, "passages")).length);
    expect(vectors).toEqual({ patched: 1, done: true });

    expect((await passage(t, "PSA.3.1")).testament).toBe("old");
    expect((await rows(t, "embeddings_1536"))[0].bookScope).toBe(`${modelConfigId}:MRK`);
    expect(await t.mutation(backfill, { table: "passages" })).toEqual({ patched: 0, done: true });
  });

  test("rebuilding passages also adds them", async () => {
    const t = await corpus();
    const before = await passage(t, "MRK.7.6");
    await t.run((ctx) => ctx.db.patch(before._id, { bookKey: undefined }));
    await t.mutation(internal.passages.rebuild, { translationCode: "BSB" });
    expect((await passage(t, "MRK.7.6")).bookKey).toBe("MRK");
  });
});
