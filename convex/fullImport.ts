/**
 * Imports many chapters from the API, in small steps that can be resumed.
 *
 * A full translation needs the owner's approval before it is started. Running a
 * chapter again is safe: unchanged chapters are not rewritten.
 */
import { v } from "convex/values";

import { internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { requireApproved } from "./lib/ingest/allowlist";
import { mapSettled, withRetry } from "./lib/ingest/retry";
import {
  booksUrl,
  chaptersFrom,
  chapterUrl,
  fetchText,
} from "./lib/ingest/source";
import * as fields from "./lib/fields";
import { requireDoc } from "./lib/require";

const BATCH_SIZE = 8;
/** Requests in flight. Writes happen one at a time. */
const CONCURRENCY = 4;

export const start = internalAction({
  args: {
    translationCode: v.string(),
    /** Source book codes to import. Leave out only for a full translation. */
    books: v.optional(v.array(v.string())),
    /** Must be true to import every book. */
    confirmFull: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<string> => {
    const { code } = requireApproved(args.translationCode);
    if (!args.books?.length && args.confirmFull !== true) {
      throw new Error("Name some books, or set confirmFull for a full import");
    }
    const listing = await withRetry(() => fetchText(booksUrl(code)));
    const chapters = chaptersFrom(JSON.parse(listing), args.books);
    const runId: string = await ctx.runMutation(internal.fullImport.createRun, {
      translationCode: code,
      chapters,
    });
    return runId;
  },
});

export const createRun = internalMutation({
  args: {
    translationCode: v.string(),
    chapters: fields.importRun.chapters,
  },
  handler: async (ctx, args) => {
    const active = await ctx.db
      .query("importRuns")
      .withIndex("by_translation", (q) =>
        q.eq("translationCode", args.translationCode),
      )
      .filter((q) => q.eq(q.field("status"), "running"))
      .first();
    if (active) {
      throw new Error(`Run ${active._id} is unfinished; use fullImport:resume`);
    }
    const now = Date.now();
    const runId = await ctx.db.insert("importRuns", {
      ...args,
      status: "running",
      nextIndex: 0,
      imported: 0,
      unchanged: 0,
      failed: 0,
      startedAt: now,
      updatedAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.fullImport.step, { runId });
    return runId;
  },
});

export const getRun = internalQuery({
  args: { runId: v.id("importRuns") },
  handler: (ctx, { runId }) => ctx.db.get(runId),
});

export const step = internalAction({
  args: { runId: v.id("importRuns") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.runQuery(internal.fullImport.getRun, { runId });
    if (!run || run.status !== "running") return;
    const batch = run.chapters.slice(run.nextIndex, run.nextIndex + BATCH_SIZE);

    const fetched = await mapSettled(batch, CONCURRENCY, async (ref) => {
      const url = chapterUrl(run.translationCode, ref.bookKey, ref.number);
      const payload = await withRetry(() => fetchText(url));
      return { payload, url, retrievedAt: Date.now() };
    });

    let imported = 0;
    let unchanged = 0;
    const failures = [];
    for (const [i, result] of fetched.entries()) {
      const ref = batch[i];
      try {
        if (result.status === "rejected") throw result.reason;
        const outcome = await ctx.runMutation(internal.ingestion.chapter, {
          translationCode: run.translationCode,
          payload: result.value.payload,
          sourceUrl: result.value.url,
          retrievedAt: result.value.retrievedAt,
        });
        if (outcome.status === "unchanged") unchanged++;
        else imported++;
      } catch (error) {
        failures.push({
          chapterKey: `${ref.bookKey}.${ref.number}`,
          sourceUrl: chapterUrl(run.translationCode, ref.bookKey, ref.number),
          error: String(error instanceof Error ? error.message : error).slice(0, 1000),
        });
      }
    }

    await ctx.runMutation(internal.fullImport.checkpoint, {
      runId,
      from: run.nextIndex,
      to: run.nextIndex + batch.length,
      imported,
      unchanged,
      failures,
    });
  },
});

export const checkpoint = internalMutation({
  args: {
    runId: v.id("importRuns"),
    from: v.number(),
    to: v.number(),
    imported: v.number(),
    unchanged: v.number(),
    failures: v.array(
      v.object({
        chapterKey: v.string(),
        sourceUrl: v.string(),
        error: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const run = await requireDoc(ctx, args.runId);
    // Another step already moved the checkpoint, such as after a double resume.
    if (run.status !== "running" || run.nextIndex !== args.from) return;
    const at = Date.now();
    for (const failure of args.failures) {
      await ctx.db.insert("importFailures", { runId: run._id, ...failure, at });
    }
    const failed = run.failed + args.failures.length;
    const done = args.to >= run.chapters.length;
    await ctx.db.patch(run._id, {
      nextIndex: args.to,
      imported: run.imported + args.imported,
      unchanged: run.unchanged + args.unchanged,
      failed,
      updatedAt: at,
      status: !done ? "running" : failed ? "completedWithFailures" : "completed",
    });
    if (!done) {
      await ctx.scheduler.runAfter(0, internal.fullImport.step, { runId: run._id });
    }
  },
});

/** Continues an unfinished run from its checkpoint. */
export const resume = internalMutation({
  args: { runId: v.id("importRuns") },
  handler: async (ctx, { runId }) => {
    const run = await requireDoc(ctx, runId);
    if (run.status !== "running") throw new Error(`Run is ${run.status}`);
    await ctx.scheduler.runAfter(0, internal.fullImport.step, { runId });
  },
});

/** Stops an unfinished run, so another can be started. */
export const abandon = internalMutation({
  args: { runId: v.id("importRuns"), reason: v.string() },
  handler: async (ctx, { runId, reason }) => {
    const run = await requireDoc(ctx, runId);
    // A finished run keeps its own result.
    if (run.status !== "running") throw new Error(`Run is ${run.status}`);
    await ctx.db.patch(runId, {
      status: "failed",
      errorSummary: reason,
      updatedAt: Date.now(),
    });
  },
});
