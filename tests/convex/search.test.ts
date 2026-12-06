// Keyword and vector retrieval with filters. Passages come from the committed
// fixtures; vectors are made-up unit vectors, and OpenAI is faked.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { ConvexError } from "convex/values";

import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { OPENAI_EMBEDDINGS_URL } from "../../convex/lib/embeddings/providers/openai";
import { keywordText } from "../../convex/lib/search/corpus";
import { isRateLimited } from "../../convex/lib/search/errors";
import { SEARCH_LIMITS, searchLimiter } from "../../convex/lib/search/limits";
import { emptyCounts, hourOf, METRIC_SHARDS } from "../../convex/lib/search/metrics";
import schema from "../../convex/schema";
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

/** The secret `/api/search` and Convex share in these tests. */
const GATEWAY = "test-gateway-secret-0123456789abcdef";

beforeEach(() => {
  queryAxis = 0;
  sent = [];
  vi.stubEnv("OPENAI_API_KEY", "sk-test-not-a-real-key");
  vi.stubEnv("SEARCH_GATEWAY_SECRET", GATEWAY);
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
  await t.mutation(internal.embeddingCutover.switchModel, {
    modelConfigId,
    expectedActiveModelConfigId: null,
  });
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

describe("ranked results", () => {
  function ranked(t: Backend, query: string, filters = {}, limit?: number) {
    return t.action(internal.search.ranked, { query, filters, limit });
  }

  /** No two results share a canonical verse. */
  async function expectNoOverlap(t: Backend, passageIds: Id<"passages">[]) {
    const all = await rows(t, "passages");
    const verses = passageIds.flatMap((id) => all.find((row) => row._id === id)!.verseIds);
    expect(new Set(verses).size).toBe(verses.length);
  }

  test("rank a passage both channels found first, as hybrid", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    const result = await ranked(t, "lord");
    expect(result).toMatchObject({ mode: "hybrid", rankingVersion: "1" });
    expect(result.degradedReason).toBeUndefined();
    expect(result.results[0]).toMatchObject({
      key: "PSA.3.1",
      matchType: "hybrid",
      ranks: { vector: 1 },
    });
    // The contextual passage around it is folded in, not shown again.
    expect(result.results[0].absorbed.some((key) => key.startsWith("PSA.3.1-"))).toBe(true);
    await expectNoOverlap(t, result.results.map((r) => r.passageId));
  });

  test("label a passage only the vector channel found as semantic", async () => {
    const t = await corpus();
    const withoutWord = (await rows(t, "passages")).find(
      (row) => row.kind === "verse" && !/lord/i.test(row.searchText),
    )!;
    await activeModel(t, { [withoutWord.key]: 0 });
    const result = await ranked(t, "lord");
    expect(result.results.find((r) => r.key === withoutWord.key)).toMatchObject({
      matchType: "semantic",
    });
  });

  test("return at most 30, none overlapping", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    const result = await ranked(t, "the", {}, 256);
    expect(result.results).toHaveLength(30);
    await expectNoOverlap(t, result.results.map((r) => r.passageId));
  });

  test.each([
    ["the query cannot be embedded", "embedding-failed", true],
    ["no model is active", "no-active-model", false],
  ])("fall back to keyword results when %s, and say so", async (_, reason, withModel) => {
    const t = await corpus();
    if (withModel) await activeModel(t, { "PSA.3.1": 0 });
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await ranked(t, "lord");
    expect(result).toMatchObject({ mode: "keyword", degradedReason: reason });
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.every((r) => r.matchType === "keyword")).toBe(true);
    await expectNoOverlap(t, result.results.map((r) => r.passageId));

    // Keyword order, with overlapping passages folded in.
    const { keyword } = await candidates(t, "lord");
    const positions = result.results.map((r) => keyword.indexOf(r.passageId));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  test("filters that contradict each other give no results", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    const result = await ranked(t, "lord", { bookKey: "PSA", testament: "new" });
    expect(result).toMatchObject({ mode: "hybrid", results: [] });
  });
});

/** A visitor id like the ones browsers send. */
const VISITOR = "00000000-0000-4000-8000-000000000001";

function search(
  t: Backend,
  query: string,
  filters = {},
  visitor = VISITOR,
  extra: { address?: string; gateway?: string } = {},
) {
  return t.action(api.search.search, { query, filters, visitor, gateway: GATEWAY, ...extra });
}

/** Keyed hashes of two addresses, as `/api/search` sends them. */
const ADDRESS = "a".repeat(64);
const OTHER_ADDRESS = "b".repeat(64);

describe("the public search", () => {
  test("answers only the web app's server, with the gateway secret", async () => {
    const t = await corpus();
    await expect(search(t, "Mk 7:6", {}, VISITOR, { gateway: "guess" })).rejects.toThrow(
      "Search is answered only through the web app",
    );
    await expect(
      search(t, "Mk 7:6", {}, VISITOR, { gateway: GATEWAY.slice(0, -1) }),
    ).rejects.toThrow("only through the web app");
    // Nothing was counted for the refused calls.
    const { value } = await t.run((ctx) =>
      searchLimiter.getValue(ctx, "visitorSearches", { key: VISITOR }),
    );
    expect(value).toBe(SEARCH_LIMITS.visitorSearches.capacity);
  });

  test("refuses every call when no gateway secret is set", async () => {
    const t = await corpus();
    vi.stubEnv("SEARCH_GATEWAY_SECRET", "");
    await expect(search(t, "Mk 7:6", {}, VISITOR, { gateway: "" })).rejects.toThrow(
      "Search is not set up",
    );
    vi.stubEnv("SEARCH_GATEWAY_SECRET", "too-short");
    await expect(search(t, "Mk 7:6", {}, VISITOR, { gateway: "too-short" })).rejects.toThrow(
      "Search is not set up",
    );
  });


  test("looks up a reference as one labelled result, ignoring filters", async () => {
    const t = await corpus();
    const result = await search(t, "Mk 7:6-7", { testament: "old" });
    expect(result).toMatchObject({ kind: "results", mode: "reference" });
    if (result.kind !== "results") throw new Error("no results");
    expect(result.results).toHaveLength(1);
    const [hit] = result.results;
    expect(hit).toMatchObject({
      label: "Mark 7:6–7",
      matchType: "reference",
      translation: { slug: "bsb", shortName: "BSB" },
      chapter: { book: "mark", number: 7, title: "Mark" },
      marked: { from: 6, to: 7 },
      href: "/bible/bsb/mark/7#verse-6",
    });
    const verses = (await rows(t, "verseTexts")).filter((row) =>
      ["MRK.7.6", "MRK.7.7"].includes(row.sourceReference),
    );
    expect(hit.text).toBe(verses.map((row) => row.text).join(" "));
  });

  test("shows a verse from the translation that has it", async () => {
    const t = await corpus();
    await t.mutation(internal.rights.approve, { code: "ENGWEBP", reviewedBy: "tester" });
    await t.mutation(internal.ingestion.chapter, fixture("ENGWEBP", "MRK-7"));
    const result = await search(t, "Mark 7:16");
    expect(result.kind === "results" && result.results[0].translation.shortName).toBe("WEB");
  });

  test.each([
    ["Mark 7:99", "Mark 7:99", "Mark 7 has 37 verses"],
    ["John 0", null, "start at 1"],
  ])("says why %s was not found", async (query, label, message) => {
    const t = await corpus();
    const result = await search(t, query);
    expect(result).toMatchObject({ kind: "reference-not-found", label });
    expect(result.kind === "reference-not-found" && result.message).toContain(message);
  });

  test("refuses a query that is too short", async () => {
    const t = await corpus();
    expect(await search(t, "a")).toEqual({
      kind: "invalid-query",
      message: "Type at least 2 characters",
    });
  });

  test("returns text results with their exact text and where to read them", async () => {
    const t = await corpus();
    const result = await search(t, "lord", { bookKey: "PSA" });
    expect(result).toMatchObject({ kind: "results", mode: "keyword" });
    if (result.kind !== "results") throw new Error("no results");
    expect(result.results.length).toBeGreaterThan(0);
    for (const hit of result.results) {
      const passage = (await rows(t, "passages")).find((row) => row.key === hit.key)!;
      expect(hit).toMatchObject({
        text: passage.searchText,
        matchType: "keyword",
        bookKey: "PSA",
        href: `/bible/bsb/psalms/3#verse-${hit.marked.from}`,
      });
      expect(hit.label).toMatch(/^Psalms 3:\d/);
    }
  });

  test("labels hybrid and semantic matches when a model is active", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    const result = await search(t, "lord");
    expect(result).toMatchObject({ kind: "results", mode: "hybrid" });
    expect(result.kind === "results" && result.results[0]).toMatchObject({
      key: "PSA.3.1",
      matchType: "hybrid",
    });
  });

  test("the reference lookup says when a query is not a reference", async () => {
    const t = await corpus();
    expect(await t.query(api.search.reference, { query: "eating pork" })).toBeNull();
  });
});

describe("limits", () => {
  /** What a refused search throws, or `undefined` if it was not refused. */
  async function refusal(promise: Promise<unknown>) {
    const error = await promise.then(
      () => undefined,
      (reason: unknown) => reason,
    );
    expect(error).toBeInstanceOf(ConvexError);
    const { data } = error as { data: unknown };
    expect(isRateLimited(data)).toBe(true);
    return data as { retryAfterSeconds: number };
  }

  /** Spends a shared limit, whichever shards hold it. */
  async function useUp(t: Backend, name: "allSearches" | "queryEmbeddings") {
    await t.run(async (ctx) => {
      let spent = 0;
      for (let tries = 0; spent < SEARCH_LIMITS[name].rate && tries < 10_000; tries++) {
        if ((await searchLimiter.limit(ctx, name)).ok) spent++;
      }
      expect(spent).toBe(SEARCH_LIMITS[name].rate);
      expect((await searchLimiter.limit(ctx, name)).ok).toBe(false);
    });
  }

  test("a visitor may search 10 times at once, then waits a few seconds", async () => {
    const t = await corpus();
    for (let i = 0; i < 10; i++) {
      expect(await search(t, "Mk 7:6")).toMatchObject({ kind: "results" });
    }
    const { retryAfterSeconds } = await refusal(search(t, "Mk 7:6"));
    expect(retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(retryAfterSeconds).toBeLessThanOrEqual(3);
    // Another visitor has their own allowance.
    const other = "00000000-0000-4000-8000-000000000002";
    expect(await search(t, "Mk 7:6", {}, other)).toMatchObject({ kind: "results" });
  });

  test("everyone waits once the shared limit is spent, and a refusal costs the visitor nothing", async () => {
    const t = await corpus();
    await useUp(t, "allSearches");
    await refusal(search(t, "Mk 7:6"));
    const { value } = await t.run((ctx) =>
      searchLimiter.getValue(ctx, "visitorSearches", { key: VISITOR }),
    );
    expect(value).toBe(SEARCH_LIMITS.visitorSearches.capacity);
  });

  test("refuses a visitor id that is not a random id", async () => {
    const t = await corpus();
    await expect(search(t, "Mk 7:6", {}, "anyone")).rejects.toThrow("Invalid visitor id");
  });

  test("an address may search 30 times at once, whichever tabs it uses", async () => {
    const t = await corpus();
    const visitor = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    for (let i = 0; i < SEARCH_LIMITS.addressSearches.capacity; i++) {
      // A new tab each time, so only the address limit counts.
      const result = await search(t, "Mk 7:6", {}, visitor(i + 10), { address: ADDRESS });
      expect(result).toMatchObject({ kind: "results" });
    }
    const { retryAfterSeconds } = await refusal(
      search(t, "Mk 7:6", {}, visitor(99), { address: ADDRESS }),
    );
    expect(retryAfterSeconds).toBeGreaterThanOrEqual(1);
    // Another address has its own allowance.
    expect(
      await search(t, "Mk 7:6", {}, visitor(99), { address: OTHER_ADDRESS }),
    ).toMatchObject({ kind: "results" });
  });

  test("a refusal by the address limit costs the visitor nothing", async () => {
    const t = await corpus();
    await t.run(async (ctx) => {
      const { capacity } = SEARCH_LIMITS.addressSearches;
      await searchLimiter.limit(ctx, "addressSearches", { key: ADDRESS, count: capacity });
    });
    await refusal(search(t, "Mk 7:6", {}, VISITOR, { address: ADDRESS }));
    const { value } = await t.run((ctx) =>
      searchLimiter.getValue(ctx, "visitorSearches", { key: VISITOR }),
    );
    expect(value).toBe(SEARCH_LIMITS.visitorSearches.capacity);
  });

  test("refuses an address that is not a keyed hash", async () => {
    const t = await corpus();
    await expect(
      search(t, "Mk 7:6", {}, VISITOR, { address: "203.0.113.7" }),
    ).rejects.toThrow("Invalid address key");
  });

  test("only text searches embed the query", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    await search(t, "Mk 7:6");
    expect(sent).toEqual([]);
    await search(t, "lord");
    expect(sent).toHaveLength(1);
  });

  test("keyword results, with nothing sent to OpenAI, once the embedding limit is spent", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    await useUp(t, "queryEmbeddings");
    const result = await search(t, "lord");
    expect(result).toMatchObject({ kind: "results", mode: "keyword" });
    expect(result.kind === "results" && result.results.length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
  });

  test("internal ranking for evaluation is not counted", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    await useUp(t, "queryEmbeddings");
    const result = await t.action(internal.search.ranked, { query: "lord", filters: {} });
    expect(result.mode).toBe("hybrid");
  });

  test("searching stores and logs nothing of the query", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    const tables = Object.keys(schema.tables) as (keyof typeof schema.tables)[];
    const count = async () =>
      Object.fromEntries(
        await Promise.all(tables.map(async (name) => [name, (await rows(t, name)).length])),
      );
    const before = await count();
    const logged = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    await search(t, "lord private question");
    vi.stubEnv("OPENAI_API_KEY", "");
    await search(t, "lord private question");
    // Only the hourly counts grow, and they hold nothing of the query.
    const after = await count();
    expect(after.searchMetrics).toBeGreaterThan(0);
    expect({ ...after, searchMetrics: 0 }).toEqual({ ...before, searchMetrics: 0 });
    const metrics = JSON.stringify(await rows(t, "searchMetrics"));
    expect(metrics).not.toMatch(/private|question|lord/);
    expect(metrics).not.toContain(VISITOR);
    for (const spy of logged) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain("private question");
    }
  });

  test("the daily cleanup keeps limits that are still running", async () => {
    const t = await corpus();
    for (let i = 0; i < 10; i++) await search(t, "Mk 7:6");
    await t.mutation(internal.searchLimits.clearOld, {});
    await refusal(search(t, "Mk 7:6"));
  });
});

describe("metrics", () => {
  async function totals(t: Backend) {
    return (await t.query(internal.searchMetrics.summary, { days: 1 })).total;
  }

  test("count how each admitted search went, and nothing else", async () => {
    const t = await corpus();
    // No model yet: keyword only, and "zebra" finds nothing.
    await search(t, "zebra");
    await activeModel(t, { "PSA.3.1": 0 });
    await search(t, "Mk 7:6");
    await search(t, "lord");
    await search(t, "x");
    await expect(search(t, "lord", { bookKey: "XYZ" })).rejects.toThrow();
    vi.stubEnv("OPENAI_API_KEY", "");
    await search(t, "lord");

    expect(await totals(t)).toMatchObject({
      searches: 6,
      references: 1,
      hybrid: 1,
      keywordOnly: { noActiveModel: 1, embeddingFailed: 1, embeddingLimit: 0 },
      empty: 1,
      refusedQueries: 1,
      failures: 1,
      queryTokens: 3,
    });
    const latency = (await totals(t)).latency;
    expect(latency.reduce((sum, n) => sum + n, 0)).toBe(6);
  });

  test("count keyword-only searches once the embedding limit is spent", async () => {
    const t = await corpus();
    await activeModel(t, { "PSA.3.1": 0 });
    // Spend every shard's tokens, as `useUp` does above.
    await t.run(async (ctx) => {
      let spent = 0;
      for (let tries = 0; spent < SEARCH_LIMITS.queryEmbeddings.rate && tries < 10_000; tries++) {
        if ((await searchLimiter.limit(ctx, "queryEmbeddings")).ok) spent++;
      }
    });
    await search(t, "lord");
    expect((await totals(t)).keywordOnly.embeddingLimit).toBe(1);
  });

  test("refusals by the limits or the gateway write nothing", async () => {
    const t = await corpus();
    await t.run(async (ctx) => {
      const { capacity } = SEARCH_LIMITS.visitorSearches;
      await searchLimiter.limit(ctx, "visitorSearches", { key: VISITOR, count: capacity });
    });
    await expect(search(t, "Mk 7:6")).rejects.toThrow();
    await expect(search(t, "Mk 7:6", {}, VISITOR, { gateway: "guess" })).rejects.toThrow();
    expect(await rows(t, "searchMetrics")).toEqual([]);
  });

  test("a search still answers when its counts cannot be written", async () => {
    const t = await corpus();
    // Two rows for every shard of this hour make the write throw.
    await t.run(async (ctx) => {
      const counts = emptyCounts();
      for (let shard = 0; shard < METRIC_SHARDS; shard++) {
        for (let copy = 0; copy < 2; copy++) {
          await ctx.db.insert("searchMetrics", { hour: hourOf(Date.now()), shard, ...counts });
        }
      }
    });
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await search(t, "Mk 7:6")).toMatchObject({ kind: "results", mode: "reference" });
    expect(warned).toHaveBeenCalledWith("Could not record search metrics");
  });

  test("evaluation and internal ranking are not counted", async () => {
    const t = await corpus();
    await t.action(internal.search.ranked, { query: "lord", filters: {} });
    expect(await rows(t, "searchMetrics")).toEqual([]);
  });
});
