// Chapter bodies are the real fixtures. The `books.json` listings are synthetic,
// shaped as the API documents them. No request leaves the machine.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { internal } from "../../convex/_generated/api";
import { backoffMs, FetchError, mapSettled, RETRY, withRetry } from "../../convex/lib/ingest/retry";
import { chaptersFrom, chapterUrl } from "../../convex/lib/ingest/source";
import { fixture } from "./fixtures";
import { testBackend } from "./setup";

const listing = (...books: [string, number][]) => ({
  books: books.map(([id, numberOfChapters]) => ({
    id,
    numberOfChapters,
    firstChapterNumber: 1,
  })),
});

describe("retry", () => {
  const noWait = () => Promise.resolve();

  test("retries a temporary failure, then succeeds", async () => {
    let calls = 0;
    const result = await withRetry(async () => {
      if (++calls < 3) throw new FetchError("503", true);
      return "ok";
    }, noWait);
    expect([result, calls]).toEqual(["ok", 3]);
  });

  test("gives up after the limit, and at once for a permanent failure", async () => {
    let calls = 0;
    const failing = (retryable: boolean) => async () => {
      calls++;
      throw new FetchError("no", retryable);
    };
    await expect(withRetry(failing(true), noWait)).rejects.toThrow("no");
    expect(calls).toBe(RETRY.attempts);
    calls = 0;
    await expect(withRetry(failing(false), noWait)).rejects.toThrow("no");
    expect(calls).toBe(1);
  });

  test("delays grow, stay capped and are jittered", () => {
    expect(backoffMs(0, () => 0.999)).toBeLessThan(RETRY.baseMs);
    expect(backoffMs(3, () => 0.999)).toBeGreaterThan(backoffMs(1, () => 0.999));
    expect(backoffMs(30, () => 0.999)).toBeLessThan(RETRY.maxMs);
    expect(backoffMs(30, () => 0)).toBe(0);
  });

  test("never runs more tasks than the limit", async () => {
    let running = 0;
    let most = 0;
    await mapSettled([...Array(20).keys()], 4, async () => {
      most = Math.max(most, ++running);
      await new Promise((done) => setTimeout(done, 1));
      running--;
    });
    expect(most).toBe(4);
  });
});

describe("source requests", () => {
  test("are only built for approved translations and known chapters", () => {
    expect(() => chapterUrl("eng_kjv", "MRK", 7)).toThrow("not approved");
    expect(() => chapterUrl("BSB", "../x", 7)).toThrow("not a chapter");
    expect(() => chapterUrl("BSB", "MRK", 0)).toThrow("not a chapter");
  });

  test("reject an unknown book instead of skipping it", () => {
    expect(() => chaptersFrom(listing(["MRK", 16], ["TOB", 14]))).toThrow("supported canon");
    expect(() => chaptersFrom(listing(["MRK", 16]), ["ACT"])).toThrow("does not list");
    expect(chaptersFrom(listing(["MRK", 2]))).toHaveLength(2);
  });
});

describe("resumable import", () => {
  let requests: string[] = [];
  // Psalm 3 is the only chapter the fake source has; 1 and 2 are missing.
  function fakeSource(failFirst = 0) {
    let flaky = failFirst;
    vi.stubGlobal("fetch", async (url: string) => {
      requests.push(url);
      if (url.endsWith("books.json")) {
        return new Response(JSON.stringify(listing(["PSA", 3])));
      }
      if (url.endsWith("/PSA/3.json")) {
        if (flaky-- > 0) return new Response("busy", { status: 503, headers: { "retry-after": "1" } });
        return new Response(fixture("BSB", "PSA-3").payload);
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

  async function run(t: ReturnType<typeof testBackend>) {
    const runId = await t.action(internal.fullImport.start, {
      translationCode: "BSB",
      books: ["PSA"],
    });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    return t.run(async (ctx) => ({
      run: await ctx.db.get(ctx.db.normalizeId("importRuns", runId)!),
      failures: await ctx.db.query("importFailures").collect(),
      verseTexts: await ctx.db.query("verseTexts").collect(),
    }));
  }

  test("needs confirmation before a full translation", async () => {
    fakeSource();
    await expect(
      testBackend().action(internal.fullImport.start, { translationCode: "BSB" }),
    ).rejects.toThrow("confirmFull");
    expect(requests).toEqual([]);
  });

  test("requests nothing for an unapproved source", async () => {
    fakeSource();
    await expect(
      testBackend().action(internal.fullImport.start, {
        translationCode: "eng_kjv",
        books: ["PSA"],
      }),
    ).rejects.toThrow("not approved");
    expect(requests).toEqual([]);
  });

  test("logs failures, retries temporary ones and adds nothing on a rerun", async () => {
    fakeSource(2);
    const t = testBackend();
    await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });

    const first = await run(t);
    expect(first.run).toMatchObject({
      status: "completedWithFailures",
      nextIndex: 3,
      imported: 1,
      failed: 2,
    });
    expect(first.failures.map((f) => f.chapterKey)).toEqual(["PSA.1", "PSA.2"]);
    expect(requests.filter((u) => u.endsWith("/PSA/3.json"))).toHaveLength(3);
    expect(requests.filter((u) => u.endsWith("/PSA/1.json"))).toHaveLength(1);

    const second = await run(t);
    expect(second.run).toMatchObject({ imported: 0, unchanged: 1, failed: 2 });
    expect(second.verseTexts).toEqual(first.verseTexts);
  });

  test("only a running run can be abandoned", async () => {
    fakeSource();
    const t = testBackend();
    const insert = (status: "running" | "completed" | "completedWithFailures" | "failed") =>
      t.run((ctx) =>
        ctx.db.insert("importRuns", {
          translationCode: "BSB",
          status,
          chapters: [{ bookKey: "PSA", number: 3 }],
          nextIndex: 0,
          imported: 0,
          unchanged: 0,
          failed: 0,
          startedAt: 0,
          updatedAt: 0,
        }),
      );
    const abandon = (runId: Awaited<ReturnType<typeof insert>>) =>
      t.mutation(internal.fullImport.abandon, { runId, reason: "made-up reason" });
    for (const status of ["completed", "completedWithFailures", "failed"] as const) {
      const runId = await insert(status);
      await expect(abandon(runId)).rejects.toThrow(`Run is ${status}`);
      expect(await t.run((ctx) => ctx.db.get(runId))).toMatchObject({ status, updatedAt: 0 });
    }
    const running = await insert("running");
    await abandon(running);
    expect(await t.run((ctx) => ctx.db.get(running))).toMatchObject({
      status: "failed",
      errorSummary: "made-up reason",
    });
  });

  test("an old checkpoint cannot move a run backwards or count twice", async () => {
    fakeSource();
    const t = testBackend();
    const runId = await t.run((ctx) =>
      ctx.db.insert("importRuns", {
        translationCode: "BSB",
        status: "running",
        chapters: [{ bookKey: "PSA", number: 3 }],
        nextIndex: 1,
        imported: 1,
        unchanged: 0,
        failed: 0,
        startedAt: 0,
        updatedAt: 0,
      }),
    );
    await t.mutation(internal.fullImport.checkpoint, {
      runId,
      from: 0,
      to: 1,
      imported: 1,
      unchanged: 0,
      failures: [],
    });
    expect((await t.run((ctx) => ctx.db.get(runId)))!.imported).toBe(1);
  });
});
