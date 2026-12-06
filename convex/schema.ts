/**
 * Initial data model (plan section 6; docs/decisions/0002 and 0003).
 *
 * Convex indexes are not unique constraints. Write each table only through its
 * upsert in `lib/writers.ts`, `ingestion.ts`, `fullImport.ts`,
 * `crossReferences.ts`, `embeddingAdmin.ts` or `searchMetrics.ts`.
 */
import { defineSchema, defineTable } from "convex/server";

import * as fields from "./lib/fields";

export default defineSchema({
  books: defineTable(fields.book)
    .index("by_key", ["key"])
    .index("by_slug", ["slug"]),

  chapters: defineTable(fields.chapter).index("by_book_and_number", [
    "bookId",
    "number",
  ]),

  verses: defineTable(fields.verse)
    .index("by_key", ["key"])
    .index("by_chapter_and_order", ["chapterId", "order"]),

  translations: defineTable(fields.translation)
    .index("by_code", ["code"])
    .index("by_slug", ["slug"]),

  verseTexts: defineTable(fields.verseText).index(
    "by_translation_and_sourceReference",
    ["translationId", "sourceReference"],
  ),

  verseMappings: defineTable(fields.verseMapping)
    .index("by_verse_and_order", ["verseId", "order"])
    .index("by_verseText_and_order", ["verseTextId", "order"])
    .index("by_verseText_and_verse", ["verseTextId", "verseId"]),

  chapterContents: defineTable(fields.chapterContent).index(
    "by_translation_and_chapter",
    ["translationId", "bookKey", "number"],
  ),

  translationBooks: defineTable(fields.translationBook).index(
    "by_translation_and_order",
    ["translationId", "bookOrder"],
  ),

  importRuns: defineTable(fields.importRun).index("by_translation", [
    "translationCode",
  ]),

  importFailures: defineTable(fields.importFailure).index("by_run", ["runId"]),

  passages: defineTable(fields.passage)
    .index("by_translation_and_key", ["translationId", "key"])
    .searchIndex("search_text", {
      searchField: "searchText",
      filterFields: ["translationId", "bookKey", "testament"],
    }),

  // `by_source` also serves as the lookup for the upsert's full logical key.
  crossReferences: defineTable(fields.crossReference)
    .index("by_source", [
      "sourceVerseId",
      "dataset",
      "relationType",
      "targetStartVerseId",
      "targetEndVerseId",
    ])
    .index("by_target", ["targetStartVerseId"])
    .index("by_import", ["importId"]),

  crossReferenceChapters: defineTable(fields.crossReferenceChapter).index(
    "by_dataset_and_chapter",
    ["dataset", "bookKey", "number"],
  ),

  crossReferenceQuarantine: defineTable(fields.crossReferenceQuarantine)
    .index("by_import", ["importId"])
    .index("by_dataset_and_reason", ["dataset", "reason"]),

  crossReferenceRuns: defineTable(fields.crossReferenceRun).index(
    "by_dataset",
    ["dataset"],
  ),

  crossReferenceFailures: defineTable(fields.crossReferenceFailure).index(
    "by_run",
    ["runId"],
  ),

  embeddingModels: defineTable(fields.embeddingModel).index("by_identity", [
    "provider",
    "model",
    "dimensions",
    "revision",
    "preprocessingVersion",
  ]),

  // One table per vector size, so models of different sizes are never mixed.
  embeddings_1536: defineTable(fields.embedding)
    .index("by_passage_and_model", ["passageId", "modelConfigId"])
    // For deleting a retired model's vectors (P7.3).
    .index("by_model", ["modelConfigId"])
    .vectorIndex("by_vector", {
      vectorField: "vector",
      dimensions: fields.EMBEDDING_DIMENSIONS,
      filterFields: ["modelConfigId", "bookScope", "testamentScope"],
    }),

  embeddingRecords: defineTable(fields.embeddingRecord)
    .index("by_passage_and_model", ["passageId", "modelConfigId"])
    .index("by_model", ["modelConfigId"]),

  embeddingJobs: defineTable(fields.embeddingJob)
    .index("by_model", ["modelConfigId"])
    .index("by_status", ["status"]),

  searchConfig: defineTable(fields.searchConfig).index("by_key", ["key"]),

  searchMetrics: defineTable(fields.searchMetric).index("by_hour_and_shard", [
    "hour",
    "shard",
  ]),
});
