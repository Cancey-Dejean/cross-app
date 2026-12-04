// The chapters are the committed cross-reference fixtures: real, unchanged API
// responses. Payloads a test changes, and the `books.json` listing, are made up.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { Doc, TableNames } from "../../convex/_generated/dataModel";
import { parseCrossReferenceChapter } from "../../convex/lib/ingest/crossReferences";
import { crossReferenceChapterUrl } from "../../convex/lib/ingest/source";
import {
  allFixtures,
  CROSS_REFERENCE_FIXTURES,
  crossReferenceFixture,
  loadedBackend,
} from "./fixtures";
import { rows, type Backend } from "./seed";
import { testBackend } from "./setup";

type Payload = {
  dataset: Record<string, unknown>;
  chapter: { content: { verse: number; references: Record<string, unknown>[] }[] };
  numberOfReferences: number;
};

const payloadOf = (name: string): Payload =>
  JSON.parse(crossReferenceFixture(name).payload);

/** A fixture with a changed payload. The counts are kept consistent. */
function changed(name: string, edit: (payload: Payload) => void) {
  const payload = payloadOf(name);
  edit(payload);
  payload.numberOfReferences = payload.chapter.content.reduce(
    (sum, item) => sum + item.references.length,
    0,
  );
  return { ...crossReferenceFixture(name), payload: JSON.stringify(payload) };
}

const importChapter = (t: Backend, input: ReturnType<typeof crossReferenceFixture>) =>
  t.mutation(internal.crossReferences.chapter, input);

async function importAll(t: Backend) {
  const outcomes = [];
  for (const name of CROSS_REFERENCE_FIXTURES) {
    outcomes.push(await importChapter(t, crossReferenceFixture(name)));
  }
  return outcomes;
}

/** Stored edges, written with canonical keys, in the dataset's order. */
async function storedEdges(t: Backend) {
  return t.run(async (ctx) => {
    const edges = await ctx.db.query("crossReferences").collect();
    const key = async (id: Doc<"crossReferences">["sourceVerseId"]) =>
      (await ctx.db.get(id))!.key;
    const out = [];
    for (const edge of edges) {
      out.push({
        source: await key(edge.sourceVerseId),
        start: await key(edge.targetStartVerseId),
        end: await key(edge.targetEndVerseId),
        score: edge.score,
        rank: edge.rank,
      });
    }
    return out.sort((a, b) => a.source.localeCompare(b.source) || a.rank - b.rank);
  });
}

const XREF_TABLES: TableNames[] = [
  "crossReferences",
  "crossReferenceChapters",
  "crossReferenceQuarantine",
];

async function snapshot(t: Backend) {
  return Promise.all(XREF_TABLES.map((table) => rows(t, table)));
}

describe("parsing a cross-reference chapter", () => {
  test("keeps every reference in the dataset's order, with its raw score", () => {
    for (const name of CROSS_REFERENCE_FIXTURES) {
      const payload = payloadOf(name);
      const parsed = parseCrossReferenceChapter(payload);
      const refs = parsed.verses.flatMap((v) => v.references);
      expect(refs).toHaveLength(payload.numberOfReferences);
      expect(refs.every((ref) => "target" in ref)).toBe(true);
      expect(parsed.datasetVersion).toBe(payload.dataset.sha256);
    }
    // Deuteronomy 14:2 lists two references with a score below zero.
    const deu2 = parseCrossReferenceChapter(payloadOf("DEU-14")).verses[1];
    expect(deu2.verse).toBe(2);
    expect(deu2.references.map((ref) => ref.rank)).toEqual(
      deu2.references.map((_, i) => i),
    );
    expect(deu2.references.filter((ref) => (ref.score ?? 0) < 0)).toHaveLength(2);
  });

  test.each([
    ["an unknown field on a verse", (p: Payload) => Object.assign(p.chapter.content[0], { note: 1 }), "unknown field"],
    ["a repeated verse", (p: Payload) => p.chapter.content.push(p.chapter.content[0]), "out of order or repeated"],
    ["a wrong total", (p: Payload) => p.chapter.content[0].references.pop(), "numberOfReferences"],
  ])("rejects the whole chapter for %s", (_name, edit, message) => {
    const payload = payloadOf("MRK-7");
    const total = payload.numberOfReferences;
    edit(payload);
    if (message !== "numberOfReferences") payload.numberOfReferences = total;
    expect(() => parseCrossReferenceChapter(payload)).toThrow(message);
  });

  test.each([
    ["an unknown field", { book: "MRK", chapter: 7, verse: 1, endChapter: 8, score: 1 }, "invalidReference"],
    ["a verse 0", { book: "MRK", chapter: 7, verse: 0, score: 1 }, "invalidReference"],
    ["a book outside the canon", { book: "TOB", chapter: 1, verse: 1, score: 1 }, "invalidReference"],
    ["a score that is not a number", { book: "MRK", chapter: 7, verse: 1, score: "high" }, "invalidReference"],
    ["a range into the next chapter", { book: "ROM", chapter: 4, verse: 24, endVerse: 1, score: 5 }, "crossChapterRange"],
    ["a range that ends where it starts", { book: "MRK", chapter: 7, verse: 3, endVerse: 3, score: 1 }, "crossChapterRange"],
  ])("marks %s for quarantine and keeps it as given", (_name, ref, problem) => {
    const payload = payloadOf("MRK-7");
    payload.chapter.content[0].references.unshift(ref);
    payload.numberOfReferences++;
    const [first] = parseCrossReferenceChapter(payload).verses[0].references;
    expect(first).toMatchObject({ rank: 0, problem, raw: JSON.stringify(ref) });
    expect(first).not.toHaveProperty("target");
  });
});

describe("importing cross-references", () => {
  test("stores each resolved reference once, with direction, score and provenance", async () => {
    const t = await loadedBackend();
    const versesBefore = await rows(t, "verses");
    const outcomes = await importAll(t);
    expect(outcomes.map((o) => o.status)).toEqual(["imported", "imported", "imported"]);

    // Expected from the payloads and the canonical verses the fixtures created.
    const known = new Set(versesBefore.map((verse) => verse.key));
    const expected = [];
    let total = 0;
    for (const name of CROSS_REFERENCE_FIXTURES) {
      const [book, chapter] = name.split("-");
      for (const item of payloadOf(name).chapter.content) {
        for (const [rank, ref] of item.references.entries()) {
          total++;
          const source = `${book}.${chapter}.${item.verse}`;
          const start = `${ref.book}.${ref.chapter}.${ref.verse}`;
          const end = `${ref.book}.${ref.chapter}.${ref.endVerse ?? ref.verse}`;
          if (known.has(source) && known.has(start) && known.has(end)) {
            expected.push({ source, start, end, score: ref.score, rank });
          }
        }
      }
    }
    expected.sort((a, b) => a.source.localeCompare(b.source) || a.rank - b.rank);
    expect(expected).toHaveLength(102);
    expect(await storedEdges(t)).toEqual(expected);

    // Nothing is guessed: no verse was created, and the rest is quarantined.
    expect(await rows(t, "verses")).toEqual(versesBefore);
    const quarantined = await rows(t, "crossReferenceQuarantine");
    expect(quarantined).toHaveLength(total - expected.length);
    // In these chapters, every one is a target outside the fixture chapters.
    expect(new Set(quarantined.map((q) => q.reason))).toEqual(new Set(["unknownTargetVerse"]));

    // Every edge points at its chapter's import record, which says where it came from.
    const chapters = await rows(t, "crossReferenceChapters");
    expect(chapters).toHaveLength(3);
    const byId = new Map(chapters.map((c) => [c._id, c]));
    for (const edge of await rows(t, "crossReferences")) {
      expect(edge).toMatchObject({ dataset: "open-cross-ref", relationType: "published" });
      const record = byId.get(edge.importId)!;
      expect(record.provenance).toEqual({
        sourceUrl: crossReferenceFixture(`${record.bookKey}-${record.number}`).sourceUrl,
        retrievedAt: crossReferenceFixture("MRK-7").retrievedAt,
      });
      expect(record.datasetVersion).toMatch(/^[0-9a-f]{64}$/);
    }
    for (const record of chapters) {
      const name = `${record.bookKey}-${record.number}`;
      expect(record.edges + record.quarantined).toBe(payloadOf(name).numberOfReferences);
    }
  });

  test("a second import changes nothing", async () => {
    const t = await loadedBackend();
    await importAll(t);
    const before = await snapshot(t);
    const again = await importAll(t);
    expect(again.map((o) => o.status)).toEqual(["unchanged", "unchanged", "unchanged"]);
    expect(await snapshot(t)).toEqual(before);
  });

  test("references resolve once their verses are imported", async () => {
    const t = testBackend();
    const first = await importChapter(t, crossReferenceFixture("MRK-7"));
    expect(first).toEqual({ status: "imported", edges: 0, quarantined: 328 });
    const held = await rows(t, "crossReferenceQuarantine");
    expect(held.every((row) => row.reason === "unknownSourceVerse")).toBe(true);

    for (const code of ["BSB", "ENGWEBP"]) {
      await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
    }
    for (const input of allFixtures()) await t.mutation(internal.ingestion.chapter, input);
    const [record] = await rows(t, "crossReferenceChapters");

    const second = await importChapter(t, crossReferenceFixture("MRK-7"));
    expect(second).toEqual({ status: "updated", edges: 24, quarantined: 304 });
    const [after] = await rows(t, "crossReferenceChapters");
    expect(after._id).toBe(record._id);
    expect(await rows(t, "crossReferenceQuarantine")).toHaveLength(304);
  });

  test("a dropped reference is removed and a changed score updated in place", async () => {
    const t = await loadedBackend();
    await importChapter(t, crossReferenceFixture("MRK-7"));
    const before = await rows(t, "crossReferences");
    const [dropped, rescored] = before;
    const keyOf = (id: string) =>
      t.run(async (ctx) => (await ctx.db.get(ctx.db.normalizeId("verses", id)!))!.key);
    const [droppedSource, rescoredSource] = [
      await keyOf(dropped.sourceVerseId),
      await keyOf(rescored.sourceVerseId),
    ];

    const outcome = await importChapter(
      t,
      changed("MRK-7", (payload) => {
        for (const item of payload.chapter.content) {
          const source = `MRK.7.${item.verse}`;
          if (source === rescoredSource) item.references[rescored.rank].score = 999;
          if (source === droppedSource) item.references.splice(dropped.rank, 1);
        }
      }),
    );
    expect(outcome).toMatchObject({ status: "updated", edges: 23 });

    const after = await rows(t, "crossReferences");
    expect(after.find((e) => e._id === dropped._id)).toBeUndefined();
    const ids = new Set(after.map((e) => e._id));
    // The others are kept, not rewritten as new records.
    expect(before.filter((e) => ids.has(e._id))).toHaveLength(23);
    const rescoredAfter = after.find(
      (e) =>
        e.sourceVerseId === rescored.sourceVerseId &&
        e.targetStartVerseId === rescored.targetStartVerseId &&
        e.targetEndVerseId === rescored.targetEndVerseId,
    );
    expect(rescoredAfter?.score).toBe(999);
  });

  test("a range into the next chapter, past the chapter's end or repeated is quarantined", async () => {
    const t = await loadedBackend();
    // Made up: Mark 7:15's reference to Mark 7:18–23 ends at verse 1 instead,
    // the one to Acts 10:14–16 ends at a verse Acts 10 does not have, and its
    // first reference to Acts is listed twice.
    const outcome = await importChapter(
      t,
      changed("MRK-7", (payload) => {
        const item = payload.chapter.content.find((i) => i.verse === 15)!;
        const ref = item.references.find((r) => r.book === "MRK" && r.chapter === 7)!;
        ref.endVerse = 1;
        item.references.find((r) => r.book === "ACT" && r.verse === 14)!.endVerse = 99;
        item.references.push({ ...item.references.find((r) => r.book === "ACT")! });
      }),
    );
    expect(outcome.edges).toBe(22);
    const reasons = (await rows(t, "crossReferenceQuarantine"))
      .filter((q) => q.sourceKey === "MRK.7.15")
      .map((q) => q.reason);
    expect(reasons).toContain("crossChapterRange");
    expect(reasons).toContain("duplicate");
    expect(reasons).toContain("unknownTargetEnd");

    const report = await t.query(internal.reports.quarantinedCrossReferences, {
      dataset: "open-cross-ref",
      reason: "crossChapterRange",
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(report.quarantined).toEqual([
      expect.objectContaining({ sourceKey: "MRK.7.15", reference: expect.stringContaining('"endVerse":1') }),
    ]);
  });

  test.each([
    ["another dataset", (i: ReturnType<typeof crossReferenceFixture>) => ({ ...i, datasetId: "tsk" }), "not approved"],
    ["a changed license", () => changed("MRK-7", (p) => (p.dataset.licenseUrl = "https://example.invalid/license")), "license address"],
    ["a changed change notice", () => changed("MRK-7", (p) => (p.dataset.licenseNotes = "Made-up notes.")), "license notes"],
    ["a payload from another dataset", () => changed("MRK-7", (p) => (p.dataset.id = "tsk")), 'expected "open-cross-ref"'],
  ])("rejects %s and writes nothing", async (_name, input, message) => {
    const t = await loadedBackend();
    await expect(importChapter(t, input(crossReferenceFixture("MRK-7")))).rejects.toThrow(message);
    for (const table of XREF_TABLES) expect(await rows(t, table)).toEqual([]);
  });
});

describe("resumable cross-reference import", () => {
  let requests: string[] = [];
  // Mark 7 is the only chapter the fake source has; 1 to 6 are missing.
  function fakeSource(failFirst = 0) {
    let flaky = failFirst;
    vi.stubGlobal("fetch", async (url: string) => {
      requests.push(url);
      if (url.endsWith("/open-cross-ref/books.json")) {
        return new Response(
          JSON.stringify({ books: [{ id: "MRK", numberOfChapters: 7, firstChapterNumber: 1 }] }),
        );
      }
      if (url.endsWith("/open-cross-ref/MRK/7.json")) {
        if (flaky-- > 0) return new Response("busy", { status: 503, headers: { "retry-after": "1" } });
        return new Response(crossReferenceFixture("MRK-7").payload);
      }
      return new Response("missing", { status: 404 });
    });
  }

  beforeEach(() => {
    requests = [];
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function run(t: Backend) {
    const runId = await t.action(internal.crossReferences.start, {
      datasetId: "open-cross-ref",
      books: ["MRK"],
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return t.run(async (ctx) => ({
      run: await ctx.db.get(ctx.db.normalizeId("crossReferenceRuns", runId)!),
      failures: await ctx.db.query("crossReferenceFailures").collect(),
      edges: await ctx.db.query("crossReferences").collect(),
    }));
  }

  test("builds addresses only for approved datasets and known chapters", () => {
    expect(crossReferenceChapterUrl("open-cross-ref", "MRK", 7)).toBe(
      "https://bible.helloao.org/api/d/open-cross-ref/MRK/7.json",
    );
    expect(() => crossReferenceChapterUrl("tsk", "MRK", 7)).toThrow("not approved");
    expect(() => crossReferenceChapterUrl("open-cross-ref", "../x", 7)).toThrow("not a chapter");
  });

  test("needs confirmation for the whole dataset, and requests nothing unapproved", async () => {
    fakeSource();
    const t = testBackend();
    await expect(
      t.action(internal.crossReferences.start, { datasetId: "open-cross-ref" }),
    ).rejects.toThrow("confirmFull");
    await expect(
      t.action(internal.crossReferences.start, { datasetId: "tsk", books: ["MRK"] }),
    ).rejects.toThrow("not approved");
    expect(requests).toEqual([]);
  });

  test("logs failures, retries temporary ones and adds nothing on a rerun", async () => {
    fakeSource(2);
    const t = await loadedBackend();

    const first = await run(t);
    expect(first.run).toMatchObject({
      status: "completedWithFailures",
      nextIndex: 7,
      imported: 1,
      failed: 6,
    });
    expect(first.failures.map((f) => f.chapterKey)).toEqual(
      ["MRK.1", "MRK.2", "MRK.3", "MRK.4", "MRK.5", "MRK.6"],
    );
    expect(requests.filter((u) => u.endsWith("/MRK/7.json"))).toHaveLength(3);
    expect(first.edges).toHaveLength(24);

    const second = await run(t);
    expect(second.run).toMatchObject({ imported: 0, unchanged: 1, failed: 6 });
    expect(second.edges).toEqual(first.edges);
  });

  test("only a running run can be abandoned", async () => {
    const t = testBackend();
    const runId = await t.run((ctx) =>
      ctx.db.insert("crossReferenceRuns", {
        dataset: "open-cross-ref",
        status: "completed",
        chapters: [{ bookKey: "MRK", number: 7 }],
        nextIndex: 1,
        imported: 1,
        unchanged: 0,
        failed: 0,
        startedAt: 0,
        updatedAt: 0,
      }),
    );
    await expect(
      t.mutation(internal.crossReferences.abandon, { runId, reason: "made-up reason" }),
    ).rejects.toThrow("Run is completed");
  });
});
