/** Field validators shared by the schema and the upserts that write each table. */
import { v } from "convex/values";

export const EMBEDDING_DIMENSIONS = 1536;

export const book = {
  /** Source book code, such as `LEV`. */
  key: v.string(),
  slug: v.string(),
  title: v.string(),
  testament: v.union(v.literal("old"), v.literal("new")),
  order: v.number(),
  canon: v.string(),
};

export const chapter = {
  bookId: v.id("books"),
  number: v.number(),
};

export const verse = {
  /** Canonical key, such as `LEV.11.7`. */
  key: v.string(),
  bookId: v.id("books"),
  chapterId: v.id("chapters"),
  /** Kept as the source writes it; use `order` for sorting. */
  label: v.string(),
  order: v.number(),
};

export const rightsReview = v.object({
  status: v.union(
    v.literal("pending"),
    v.literal("approved"),
    v.literal("rejected"),
  ),
  reviewedBy: v.optional(v.string()),
  reviewedAt: v.optional(v.number()),
  notes: v.optional(v.string()),
});

/** What a source says about a translation. None of it grants approval. */
export const translationMetadata = {
  code: v.string(),
  name: v.string(),
  language: v.string(),
  license: v.string(),
  licenseUrl: v.string(),
  attribution: v.optional(v.string()),
  sourceUrl: v.string(),
};

export const translation = {
  ...translationMetadata,
  enabled: v.boolean(),
  rightsReview,
};

/** Verse content parts, as seen in the source samples. */
export const segment = v.union(
  v.object({
    type: v.literal("text"),
    text: v.string(),
    poem: v.optional(v.number()),
    wordsOfJesus: v.optional(v.boolean()),
  }),
  v.object({ type: v.literal("lineBreak") }),
  v.object({ type: v.literal("footnote"), noteId: v.number() }),
);

export const verseText = {
  translationId: v.id("translations"),
  /** The translation's own reference, which may differ from canonical keys. */
  sourceReference: v.string(),
  text: v.string(),
  segments: v.array(segment),
  contentHash: v.string(),
  provenance: v.object({
    sourceUrl: v.string(),
    retrievedAt: v.number(),
  }),
};

// The rules for choosing a mapping type are defined in Phase 2.
export const verseMapping = {
  verseId: v.id("verses"),
  verseTextId: v.id("verseTexts"),
  type: v.union(
    v.literal("exact"),
    v.literal("combined"),
    v.literal("split"),
    v.literal("alternate"),
  ),
  order: v.number(),
};

export const passage = {
  /** Stable, deterministic chunk key. */
  key: v.string(),
  translationId: v.id("translations"),
  startVerseKey: v.string(),
  endVerseKey: v.string(),
  verseIds: v.array(v.id("verses")),
  searchText: v.string(),
  contentHash: v.string(),
  chunkingVersion: v.string(),
};

export const crossReference = {
  sourceVerseId: v.id("verses"),
  targetStartVerseId: v.id("verses"),
  /** Equals the start for a single verse. */
  targetEndVerseId: v.id("verses"),
  dataset: v.string(),
  /** As supplied by the dataset. Its meaning is not documented. */
  score: v.optional(v.number()),
  relationType: v.union(v.literal("published"), v.literal("semantic")),
};

export const embeddingModelIdentity = {
  provider: v.string(),
  model: v.string(),
  dimensions: v.number(),
  revision: v.string(),
  preprocessingVersion: v.string(),
};

export const embeddingModel = {
  ...embeddingModelIdentity,
  status: v.union(
    v.literal("building"),
    v.literal("ready"),
    v.literal("retired"),
  ),
  /** Which embedding table and index serve this model. */
  routingKey: v.string(),
};

export const embedding = {
  passageId: v.id("passages"),
  modelConfigId: v.id("embeddingModels"),
  contentHash: v.string(),
  vector: v.array(v.float64()),
};

export const embeddingJob = {
  modelConfigId: v.id("embeddingModels"),
  status: v.union(
    v.literal("pending"),
    v.literal("running"),
    v.literal("paused"),
    v.literal("completed"),
    v.literal("failed"),
  ),
  cursor: v.optional(v.string()),
  total: v.number(),
  processed: v.number(),
  failed: v.number(),
  attempts: v.number(),
  startedAt: v.optional(v.number()),
  updatedAt: v.number(),
  completedAt: v.optional(v.number()),
  errorSummary: v.optional(v.string()),
};

export const searchConfig = {
  key: v.literal("default"),
  activeModelConfigId: v.optional(v.id("embeddingModels")),
  previousModelConfigId: v.optional(v.id("embeddingModels")),
  rankingConfigVersion: v.string(),
};
