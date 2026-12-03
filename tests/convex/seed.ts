// Placeholder records shared by the Convex tests. No test data is scripture.
import { internal } from "../../convex/_generated/api";
import type { TableNames } from "../../convex/_generated/dataModel";
import { ALLOWED_MODELS } from "../../convex/lib/embeddings/factory";
import { testBackend } from "./setup";

/** The identity of the first allowlisted model, as `registerModel` takes it. */
export function modelIdentity() {
  const { provider, model, dimensions, revision, preprocessingVersion } = ALLOWED_MODELS[0];
  return { provider, model, dimensions, revision, preprocessingVersion };
}

export type Backend = ReturnType<typeof testBackend>;

export const book = {
  key: "TST",
  slug: "test-book",
  title: "Test Book",
  testament: "old" as const,
  order: 1,
  canon: "test",
};

export const translation = {
  code: "TEST",
  slug: "test",
  shortName: "TEST",
  name: "Test Translation",
  language: "eng",
  license: "test-license",
  licenseUrl: "https://example.test/license",
  sourceUrl: "https://example.test/source",
};

export function rows<Table extends TableNames>(t: Backend, table: Table) {
  return t.run((ctx) => ctx.db.query(table).collect());
}

export async function seed(t: Backend) {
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
    key: "TST.1.1",
    kind: "verse" as const,
    translationId,
    startVerseKey: "TST.1.1",
    endVerseKey: "TST.1.1",
    verseIds: [verseId],
    searchText: "placeholder text",
    contentHash: "hash-1",
    chunkingVersion: "test",
  };
  const passageId = await t.mutation(s.upsertPassage, passage);
  const modelConfigId = await t.mutation(
    internal.embeddingAdmin.registerModel,
    modelIdentity(),
  );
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
