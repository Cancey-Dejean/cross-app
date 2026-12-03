// Passages built from the committed fixtures. Real text comes only from those
// fixtures; records marked "synthetic" are made up and are not scripture.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { allFixtures, fixture } from "./fixtures";
import { rows, type Backend } from "./seed";
import { testBackend } from "./setup";

async function approve(t: Backend) {
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
}

async function imported(...names: [string, string][]) {
  const t = testBackend();
  await approve(t);
  for (const [code, name] of names) {
    await t.mutation(internal.ingestion.chapter, fixture(code, name));
  }
  return t;
}

const contextKeys = (passages: Doc<"passages">[]) =>
  passages.filter((p) => p.kind === "context").map((p) => p.key);

/** The stored passages without system fields, for comparing two builds. */
const content = (passages: Doc<"passages">[]) =>
  passages
    .map((p) => ({
      key: p.key,
      kind: p.kind,
      startVerseKey: p.startVerseKey,
      endVerseKey: p.endVerseKey,
      verses: p.verseIds.length,
      searchText: p.searchText,
      contentHash: p.contentHash,
      chunkingVersion: p.chunkingVersion,
    }))
    .sort((a, b) => a.key.localeCompare(b.key));

describe("importing a chapter", () => {
  test("builds a passage per verse and passages that follow the headings", async () => {
    const t = await imported(["BSB", "MRK-7"]);
    const passages = await rows(t, "passages");
    // BSB has no Mark 7:16.
    expect(passages.filter((p) => p.kind === "verse")).toHaveLength(36);
    expect(contextKeys(passages)).toEqual([
      "MRK.7.1-MRK.7.8",
      "MRK.7.9-MRK.7.13",
      "MRK.7.14-MRK.7.19",
      "MRK.7.20-MRK.7.23",
      "MRK.7.24-MRK.7.30",
      "MRK.7.31-MRK.7.37",
    ]);
    const across = passages.find((p) => p.key === "MRK.7.14-MRK.7.19")!;
    expect(across).toMatchObject({ startVerseKey: "MRK.7.14", endVerseKey: "MRK.7.19" });
    expect(across.verseIds).toHaveLength(5);
  });

  test("keeps each translation's passages apart", async () => {
    const t = await imported(["BSB", "PSA-3"], ["ENGWEBP", "PSA-3"]);
    const passages = await rows(t, "passages");
    const translations = new Set(passages.map((p) => p.translationId));
    expect(translations.size).toBe(2);
    expect(contextKeys(passages)).toEqual(["PSA.3.1-PSA.3.8", "PSA.3.1-PSA.3.8"]);
  });

  test("again with the same content writes nothing new", async () => {
    const t = await imported(["BSB", "MRK-7"]);
    const before = await rows(t, "passages");
    await t.mutation(internal.ingestion.chapter, fixture("BSB", "MRK-7"));
    expect(await rows(t, "passages")).toEqual(before);
  });

  test("every fixture builds passages within the limits", async () => {
    const t = testBackend();
    await approve(t);
    for (const input of allFixtures()) {
      await t.mutation(internal.ingestion.chapter, input);
    }
    const passages = await rows(t, "passages");
    const verseTexts = await rows(t, "verseTexts");
    expect(passages.filter((p) => p.kind === "verse")).toHaveLength(verseTexts.length);
    for (const passage of passages.filter((p) => p.kind === "context")) {
      expect(passage.verseIds.length, passage.key).toBeLessThanOrEqual(8);
      expect(passage.verseIds.length, passage.key).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("rebuilding", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function rebuild(t: Backend, translationCode = "BSB") {
    const first = await t.mutation(internal.passages.rebuild, { translationCode });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return first;
  }

  test("gives the same passages and keys from stored chapters", async () => {
    const names = ["ACT-10", "DEU-14", "LEV-11", "MRK-7", "PSA-3", "ROM-14"];
    const t = await imported(...names.map((name): [string, string] => ["BSB", name]));
    const built = content(await rows(t, "passages"));
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("passages").collect()) await ctx.db.delete(row._id);
    });

    const first = await rebuild(t);
    expect(first).toMatchObject({ total: 6, next: 4 });
    expect(content(await rows(t, "passages"))).toEqual(built);
  });

  test("changes nothing that is up to date", async () => {
    const t = await imported(["BSB", "MRK-7"]);
    const before = await rows(t, "passages");
    expect(await rebuild(t)).toMatchObject({ written: 0, removed: 0, next: null });
    expect(await rows(t, "passages")).toEqual(before);
  });

  test("removes a passage it no longer builds, with its vectors", async () => {
    const t = await imported(["BSB", "MRK-7"]);
    const [verse] = await rows(t, "verses");
    const [translation] = await rows(t, "translations");
    const modelConfigId = await t.run((ctx) =>
      ctx.db.insert("embeddingModels", {
        provider: "synthetic",
        model: "synthetic",
        dimensions: 1536,
        revision: "synthetic",
        preprocessingVersion: "synthetic",
        routingKey: "embeddings_1536",
        status: "building",
      }),
    );
    await t.run(async (ctx) => {
      const passageId = await ctx.db.insert("passages", {
        key: "MRK.7.1-MRK.7.2",
        kind: "context",
        translationId: translation._id,
        startVerseKey: verse.key,
        endVerseKey: verse.key,
        verseIds: [verse._id],
        searchText: "synthetic",
        contentHash: "synthetic",
        chunkingVersion: "0",
      });
      await ctx.db.insert("embeddings_1536", {
        passageId,
        modelConfigId,
        contentHash: "synthetic",
        vector: Array(1536).fill(0),
      });
      await ctx.db.insert("embeddingRecords", {
        passageId,
        modelConfigId,
        contentHash: "synthetic",
      });
    });

    expect(await rebuild(t)).toMatchObject({ removed: 1 });
    const keys = (await rows(t, "passages")).map((p) => p.key);
    expect(keys).not.toContain("MRK.7.1-MRK.7.2");
    expect(await rows(t, "embeddings_1536")).toEqual([]);
    expect(await rows(t, "embeddingRecords")).toEqual([]);
  });

  test("refuses a translation without a recorded approval", async () => {
    const t = testBackend();
    await expect(rebuild(t, "eng_kjv")).rejects.toThrow("not approved");
    await expect(rebuild(t, "BSB")).rejects.toThrow("no recorded approval");
  });
});
