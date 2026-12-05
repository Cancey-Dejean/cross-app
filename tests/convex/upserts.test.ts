// Records here are placeholders. No test data is scripture.
import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { TableNames } from "../../convex/_generated/dataModel";
import { book, rows, seed, translation, type Backend } from "./seed";
import { testBackend } from "./setup";

describe("repeat writes", () => {
  test("create no duplicates in any table with an upsert", async () => {
    const t = testBackend();
    // A placeholder chapter import for the edge's provenance.
    const importId = await t.run((ctx) =>
      ctx.db.insert("crossReferenceChapters", {
        dataset: "test",
        bookKey: "TST",
        number: 1,
        datasetVersion: "test",
        contentHash: "hash-1",
        edges: 1,
        quarantined: 0,
        provenance: { sourceUrl: "https://example.test/xref", retrievedAt: 0 },
      }),
    );
    const write = async () => {
      const ids = await seed(t);
      await t.mutation(internal.scriptures.upsertVerseMapping, {
        verseId: ids.verseId,
        verseTextId: ids.verseTextId,
        type: "exact",
        order: 0,
      });
      await t.mutation(internal.scriptures.upsertCrossReference, {
        sourceVerseId: ids.verseId,
        targetStartVerseId: ids.verseId,
        targetEndVerseId: ids.verseId,
        dataset: "test",
        relationType: "published",
        score: 1,
        rank: 0,
        importId,
      });
      await t.mutation(internal.embeddingAdmin.upsertEmbedding1536, {
        passageId: ids.passageId,
        modelConfigId: ids.modelConfigId,
        contentHash: "hash-1",
        vector: Array(1536).fill(0.5),
      });
      await t.mutation(internal.embeddingAdmin.ensureSearchConfig, {
        rankingConfigVersion: "1",
      });
    };
    await write();
    await write();

    const tables: TableNames[] = [
      "books",
      "chapters",
      "verses",
      "translations",
      "verseTexts",
      "verseMappings",
      "passages",
      "crossReferences",
      "embeddingModels",
      "embeddings_1536",
      "embeddingRecords",
      "searchConfig",
    ];
    for (const table of tables) {
      expect(await rows(t, table), table).toHaveLength(1);
    }
  });

  test("update the record and drop optional fields the source removed", async () => {
    const t = testBackend();
    const upsert = internal.scriptures.upsertTranslation;
    const first = await t.mutation(upsert, {
      ...translation,
      attribution: "credit",
    });
    const second = await t.mutation(upsert, {
      ...translation,
      name: "Renamed",
    });
    expect(second).toBe(first);
    const [row] = await rows(t, "translations");
    expect(row.name).toBe("Renamed");
    expect(row.attribution).toBeUndefined();
  });

  test("fail loudly when a key already has two records", async () => {
    const t = testBackend();
    await t.run(async (ctx) => {
      await ctx.db.insert("books", book);
      await ctx.db.insert("books", book);
    });
    await expect(
      t.mutation(internal.scriptures.upsertBook, book),
    ).rejects.toThrow();
  });

  test("reject a slug that belongs to another book", async () => {
    const t = testBackend();
    await t.mutation(internal.scriptures.upsertBook, book);
    await expect(
      t.mutation(internal.scriptures.upsertBook, { ...book, key: "OTH" }),
    ).rejects.toThrow("belongs to book TST");
    expect(await rows(t, "books")).toHaveLength(1);
  });
});

describe("translation rights", () => {
  async function approved(t: Backend) {
    const id = await t.mutation(
      internal.scriptures.upsertTranslation,
      translation,
    );
    await t.run((ctx) =>
      ctx.db.patch(id, {
        enabled: true,
        rightsReview: { status: "approved", reviewedBy: "tester" },
      }),
    );
  }

  test("a new translation starts disabled and pending", async () => {
    const t = testBackend();
    await t.mutation(internal.scriptures.upsertTranslation, translation);
    const [row] = await rows(t, "translations");
    expect(row.enabled).toBe(false);
    expect(row.rightsReview).toEqual({ status: "pending" });
  });

  test("re-importing the same license keeps the decision", async () => {
    const t = testBackend();
    await approved(t);
    await t.mutation(internal.scriptures.upsertTranslation, translation);
    const [row] = await rows(t, "translations");
    expect(row.enabled).toBe(true);
    expect(row.rightsReview.status).toBe("approved");
  });

  test.each([
    { license: "other-license" },
    { licenseUrl: "https://example.test/other" },
    { attribution: "new credit" },
  ])("a change to %o sends it back to review", async (change) => {
    const t = testBackend();
    await approved(t);
    await t.mutation(internal.scriptures.upsertTranslation, {
      ...translation,
      ...change,
    });
    const [row] = await rows(t, "translations");
    expect(row.enabled).toBe(false);
    expect(row.rightsReview).toEqual({ status: "pending" });
  });
});

describe("vector checks", () => {
  test.each([
    ["a short vector", Array(1535).fill(0.5)],
    ["a non-finite value", [...Array(1535).fill(0.5), Number.NaN]],
  ])("reject %s", async (_name, vector) => {
    const t = testBackend();
    const { passageId, modelConfigId } = await seed(t);
    await expect(
      t.mutation(internal.embeddingAdmin.upsertEmbedding1536, {
        passageId,
        modelConfigId,
        contentHash: "hash-1",
        vector,
      }),
    ).rejects.toThrow("finite numbers");
    expect(await rows(t, "embeddings_1536")).toHaveLength(0);
  });

  test("reject a vector made from out-of-date content", async () => {
    const t = testBackend();
    const { passageId, modelConfigId } = await seed(t);
    await expect(
      t.mutation(internal.embeddingAdmin.upsertEmbedding1536, {
        passageId,
        modelConfigId,
        contentHash: "old-hash",
        vector: Array(1536).fill(0.5),
      }),
    ).rejects.toThrow("out-of-date");
  });
});

test("reject a verse whose chapter belongs to another book", async () => {
  const t = testBackend();
  const { chapterId } = await seed(t);
  const otherBookId = await t.mutation(internal.scriptures.upsertBook, {
    ...book,
    key: "OTH",
    slug: "other",
  });
  await expect(
    t.mutation(internal.scriptures.upsertVerse, {
      key: "OTH.1.1",
      bookId: otherBookId,
      chapterId,
      label: "1",
      order: 2,
    }),
  ).rejects.toThrow("another book");
});

test("search.ts makes public only the search and the reference lookup", async () => {
  const search = await import("../../convex/search");
  // Registered functions say what they are; internal ones also say so.
  const isPublic = (value: unknown) => {
    const fn = value as Record<string, unknown>;
    return Boolean(fn.isQuery || fn.isMutation || fn.isAction) && !fn.isInternal;
  };
  const publicNames = Object.entries(search)
    .filter(([, value]) => isPublic(value))
    .map(([name]) => name);
  expect(publicNames.sort()).toEqual(["reference", "search"]);
});

test("adminEmbeddings.ts makes public only the dashboard's two reads", async () => {
  const admin = await import("../../convex/adminEmbeddings");
  const isPublic = (value: unknown) => {
    const fn = value as Record<string, unknown>;
    return Boolean(fn.isQuery || fn.isMutation || fn.isAction) && !fn.isInternal;
  };
  const publicNames = Object.entries(admin)
    .filter(([, value]) => isPublic(value))
    .map(([name]) => name);
  // No mutation: the dashboard is read-only, and each read checks for an
  // administrator (tests/convex/adminEmbeddings.test.ts).
  expect(publicNames.sort()).toEqual(["coverage", "overview"]);
  expect((admin.overview as unknown as Record<string, unknown>).isQuery).toBe(true);
  expect((admin.coverage as unknown as Record<string, unknown>).isAction).toBe(true);
});

test("adminEmbeddingActions.ts makes public only the dashboard's actions", async () => {
  const actions = await import("../../convex/adminEmbeddingActions");
  const kinds = Object.fromEntries(
    Object.entries(actions).map(([name, value]) => {
      const fn = value as unknown as Record<string, unknown>;
      expect(fn.isInternal).toBeFalsy();
      return [name, fn.isMutation ? "mutation" : fn.isAction ? "action" : "other"];
    }),
  );
  // Each checks for an administrator (tests/convex/adminEmbeddingActions.test.ts).
  expect(kinds).toEqual({
    startBackfill: "action",
    pauseJob: "mutation",
    resumeJob: "mutation",
    validate: "action",
    activate: "action",
    rollback: "action",
    retire: "mutation",
    cleanup: "mutation",
  });
});

test("every function outside reader.ts, search.ts and the admin files is internal", async () => {
  const modules = await Promise.all([
    import("../../convex/searchFilters"),
    import("../../convex/searchLimits"),
    import("../../convex/searchEvaluation"),
    import("../../convex/scriptures"),
    import("../../convex/embeddingAdmin"),
    import("../../convex/embeddingSearch"),
    import("../../convex/embeddingJobs"),
    import("../../convex/embeddingCoverage"),
    import("../../convex/embeddingMigration"),
    import("../../convex/embeddingCutover"),
    import("../../convex/passages"),
    import("../../convex/rights"),
    import("../../convex/ingestion"),
    import("../../convex/fullImport"),
    import("../../convex/reports"),
  ]);
  const functions = modules.flatMap((module) => Object.values(module));
  expect(functions.length).toBeGreaterThan(0);
  for (const fn of functions) {
    expect(fn).toHaveProperty("isInternal", true);
  }
});
