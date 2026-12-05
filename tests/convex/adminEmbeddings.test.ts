// The embeddings dashboard's reads (ADR 0014): only a signed-in user on the
// deployment's ADMIN_USER_IDS list sees anything. Identities are made up;
// convex-test stands in for a Clerk token.
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { adminUserIds, isAdminRefused } from "../../convex/lib/admin";
import { fixture } from "./fixtures";
import { type Backend, modelIdentity, rows } from "./seed";
import { testBackend } from "./setup";

const ADMIN = { subject: "user_admin", issuer: "https://clerk.test" };
const OTHER = { subject: "user_other", issuer: "https://clerk.test" };

beforeEach(() => {
  vi.stubEnv("ADMIN_USER_IDS", ` ${ADMIN.subject} , user_second,`);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** Psalm 3 in the BSB, with one model serving search and one being built. */
async function deployment() {
  const t = testBackend();
  await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
  await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
  await t.mutation(internal.embeddingAdmin.ensureSearchConfig, { rankingConfigVersion: "test" });
  const activeId = await t.mutation(internal.embeddingAdmin.registerModel, modelIdentity());
  const passages = await rows(t, "passages");
  for (const [index, passage] of passages.entries()) {
    await t.mutation(internal.embeddingAdmin.upsertEmbedding1536, {
      passageId: passage._id,
      modelConfigId: activeId,
      contentHash: passage.contentHash,
      vector: Array.from({ length: 1536 }, (_, i) => (i === index ? 1 : 0)),
    });
  }
  await t.run((ctx) => ctx.db.patch(activeId, { status: "ready" }));
  await t.mutation(internal.embeddingCutover.switchModel, {
    modelConfigId: activeId,
    expectedActiveModelConfigId: null,
  });
  const [translation] = await rows(t, "translations");
  const now = Date.UTC(2026, 11, 5);
  await t.run(async (ctx) => {
    await ctx.db.insert("embeddingJobs", {
      modelConfigId: activeId,
      translationId: translation._id,
      kinds: ["verse", "context"],
      status: "completed",
      total: passages.length,
      processed: passages.length,
      failed: 0,
      attempts: 1,
      tokens: 500,
      startedAt: now - 60_000,
      updatedAt: now,
      completedAt: now,
    });
  });
  return { t, activeId, passages: passages.length, completedAt: now };
}

describe("who may read", () => {
  test("a visitor who is not signed in learns only that", async () => {
    const { t } = await deployment();
    expect(await t.query(api.adminEmbeddings.overview, {})).toEqual({ access: "signed-out" });
  });

  test("a signed-in user who is not on the list is refused", async () => {
    const { t } = await deployment();
    expect(await t.withIdentity(OTHER).query(api.adminEmbeddings.overview, {})).toEqual({
      access: "forbidden",
    });
  });

  test("nobody is an administrator when the list is not set", async () => {
    vi.stubEnv("ADMIN_USER_IDS", undefined);
    const { t } = await deployment();
    expect(await t.withIdentity(ADMIN).query(api.adminEmbeddings.overview, {})).toEqual({
      access: "forbidden",
    });
  });

  test("coverage refuses anyone but an administrator", async () => {
    const { t, activeId } = await deployment();
    for (const [caller, code] of [
      [t, "signed-out"],
      [t.withIdentity(OTHER), "forbidden"],
    ] as const) {
      const error = await caller
        .action(api.adminEmbeddings.coverage, { modelConfigId: activeId })
        .catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(ConvexError);
      expect((error as ConvexError<{ code: string }>).data).toEqual({ code });
      expect(isAdminRefused((error as ConvexError<{ code: string }>).data)).toBe(true);
    }
  });

  test("the list is split on commas, ignoring spaces and gaps", () => {
    expect([...adminUserIds(" a , b,,c ")]).toEqual(["a", "b", "c"]);
    expect(adminUserIds("").size).toBe(0);
  });
});

describe("what an administrator sees", () => {
  test("models, their roles, jobs and the last successful indexing", async () => {
    const { t, activeId, passages, completedAt } = await deployment();
    const targetId = await t.mutation(internal.embeddingAdmin.registerModel, {
      ...modelIdentity(),
      model: "text-embedding-3-large",
      revision: "2026-12-04",
    });
    const [translation] = await rows(t, "translations");
    await t.run((ctx) =>
      ctx.db.insert("embeddingJobs", {
        modelConfigId: targetId,
        translationId: translation._id,
        kinds: ["verse", "context"],
        status: "failed",
        total: passages,
        processed: 3,
        failed: 1,
        attempts: 2,
        tokens: 30,
        updatedAt: completedAt + 1,
        errorSummary: "HTTP 429",
      }),
    );

    const overview = await t.withIdentity(ADMIN).query(api.adminEmbeddings.overview, {});
    if (overview.access !== "admin") throw new Error("expected admin access");
    expect(overview.settings).toEqual({
      activeModelConfigId: activeId,
      previousModelConfigId: null,
      rankingConfigVersion: "test",
    });
    expect(overview.models).toEqual([
      expect.objectContaining({
        _id: activeId,
        status: "ready",
        role: "active",
        allowlisted: true,
        lastIndexedAt: completedAt,
      }),
      expect.objectContaining({
        _id: targetId,
        model: "text-embedding-3-large",
        status: "building",
        role: null,
        allowlisted: true,
        lastIndexedAt: null,
      }),
    ]);
    // Newest first; the failed job carries its error.
    expect(overview.jobs.map((job) => [job.modelConfigId, job.status])).toEqual([
      [targetId, "failed"],
      [activeId, "completed"],
    ]);
    expect(overview.jobs[0]).toMatchObject({
      translationCode: "BSB",
      processed: 3,
      failed: 1,
      errorSummary: "HTTP 429",
      completedAt: null,
    });
  });

  test("the rollback target is marked", async () => {
    const { t, activeId } = await deployment();
    const nextId = await t.mutation(internal.embeddingAdmin.registerModel, {
      ...modelIdentity(),
      model: "text-embedding-3-large",
      revision: "2026-12-04",
    });
    await t.run(async (ctx) => {
      await ctx.db.patch(nextId, { status: "ready" });
      const config = await ctx.db.query("searchConfig").unique();
      await ctx.db.patch(config!._id, {
        activeModelConfigId: nextId,
        previousModelConfigId: activeId,
      });
    });
    const overview = await t.withIdentity(ADMIN).query(api.adminEmbeddings.overview, {});
    if (overview.access !== "admin") throw new Error("expected admin access");
    expect(Object.fromEntries(overview.models.map((model) => [model._id, model.role]))).toEqual({
      [activeId]: "rollback",
      [nextId]: "active",
    });
  });

  test("before anything is set up", async () => {
    const t: Backend = testBackend();
    expect(await t.withIdentity(ADMIN).query(api.adminEmbeddings.overview, {})).toEqual({
      access: "admin",
      settings: null,
      models: [],
      jobs: [],
      unregistered: expect.any(Array),
      querySet: expect.objectContaining({ queries: expect.any(Number) }),
    });
  });

  test("coverage of everything search reads, on request", async () => {
    const { t, activeId, passages } = await deployment();
    const changed = (await rows(t, "passages")).find((row) => row.key === "PSA.3.2")!;
    await t.run((ctx) => ctx.db.patch(changed._id, { contentHash: "changed-at-the-source" }));

    expect(
      await t.withIdentity(ADMIN).action(api.adminEmbeddings.coverage, { modelConfigId: activeId }),
    ).toEqual({
      passages,
      current: passages - 1,
      stale: 1,
      missing: 0,
      examples: ["PSA.3.2"],
    });
  });
});
