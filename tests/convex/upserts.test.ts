// Records here are placeholders. No test data is scripture.
import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import type { TableNames } from "../../convex/_generated/dataModel";
import { testBackend } from "./setup";

type Backend = ReturnType<typeof testBackend>;

const book = {
  key: "TST",
  slug: "test-book",
  title: "Test Book",
  testament: "old" as const,
  order: 1,
  canon: "test",
};

const translation = {
  code: "TEST",
  slug: "test",
  shortName: "TEST",
  name: "Test Translation",
  language: "eng",
  license: "test-license",
  licenseUrl: "https://example.test/license",
  sourceUrl: "https://example.test/source",
};

function rows<Table extends TableNames>(t: Backend, table: Table) {
  return t.run((ctx) => ctx.db.query(table).collect());
}

async function seed(t: Backend) {
  const s = internal.scriptures;
  const bookId = await t.mutation(s.upsertBook, book);
  const chapterId = await t.mutation(s.upsertChapter, { bookId, number: 1 });
  const verseId = await t.mutation(s.upsertVerse, {
    key: "TST.1.1",
    bookId,
    chapterId,
    label: "1",
    order: 1,
  });
  const translationId = await t.mutation(s.upsertTranslation, translation);
  const verseText = {
    translationId,
    sourceReference: "TST.1.1",
    text: "placeholder text",
    segments: [{ type: "text" as const, text: "placeholder text" }],
    contentHash: "hash-1",
    provenance: { sourceUrl: translation.sourceUrl, retrievedAt: 0 },
  };
  const verseTextId = await t.mutation(s.upsertVerseText, verseText);
  const passage = {
    key: "TST.1.1-TST.1.1",
    translationId,
    startVerseKey: "TST.1.1",
    endVerseKey: "TST.1.1",
    verseIds: [verseId],
    searchText: "placeholder text",
    contentHash: "hash-1",
    chunkingVersion: "test",
  };
  const passageId = await t.mutation(s.upsertPassage, passage);
  const modelConfigId = await t.mutation(internal.embeddingAdmin.registerModel, {
    provider: "test",
    model: "test-model",
    dimensions: 1536,
    revision: "1",
    preprocessingVersion: "1",
    routingKey: "embeddings_1536",
  });
  return {
    bookId,
    chapterId,
    verseId,
    translationId,
    verseText,
    verseTextId,
    passage,
    passageId,
    modelConfigId,
  };
}

describe("repeat writes", () => {
  test("create no duplicates in any table with an upsert", async () => {
    const t = testBackend();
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

test("every function outside reader.ts is internal", async () => {
  const modules = await Promise.all([
    import("../../convex/scriptures"),
    import("../../convex/embeddingAdmin"),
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
