/** Field validators shared by the schema and the upserts that write each table. */
import { v } from "convex/values";

export const EMBEDDING_DIMENSIONS = 1536;

export const testament = v.union(v.literal("old"), v.literal("new"));

export const book = {
  /** Source book code, such as `LEV`. */
  key: v.string(),
  slug: v.string(),
  title: v.string(),
  testament,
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
  /** Used in reader addresses, such as `web`. */
  slug: v.string(),
  shortName: v.string(),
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
    /** A title printed inside a verse. Not part of the verse text. */
    descriptive: v.optional(v.boolean()),
  }),
  v.object({ type: v.literal("lineBreak"), paragraph: v.optional(v.string()) }),
  v.object({ type: v.literal("footnote"), noteId: v.number() }),
  /** A heading printed inside a verse. Not part of the verse text. */
  v.object({ type: v.literal("heading"), text: v.string() }),
);

const provenance = v.object({
  sourceUrl: v.string(),
  retrievedAt: v.number(),
});

export const verseText = {
  translationId: v.id("translations"),
  /** The translation's own reference, which may differ from canonical keys. */
  sourceReference: v.string(),
  text: v.string(),
  segments: v.array(segment),
  contentHash: v.string(),
  provenance,
};

// How a type is chosen: `lib/ingest/versification.ts`.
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

/** A chapter's layout in one translation, kept apart from verse text. */
export const chapterContent = {
  translationId: v.id("translations"),
  bookKey: v.string(),
  number: v.number(),
  /** The translation's own name for the book. */
  bookName: v.string(),
  blocks: v.array(
    v.union(
      v.object({ type: v.literal("heading"), text: v.string() }),
      v.object({
        type: v.literal("subtitle"),
        text: v.string(),
        noteIds: v.optional(v.array(v.number())),
      }),
      v.object({
        type: v.literal("lineBreak"),
        paragraph: v.optional(v.string()),
      }),
      v.object({ type: v.literal("verse"), sourceReference: v.string() }),
    ),
  ),
  footnotes: v.array(
    v.object({
      noteId: v.number(),
      caller: v.string(),
      text: v.string(),
      verse: v.number(),
    }),
  ),
  /** Numbered verses the source gives only a footnote: no verse text exists. */
  wordlessVerses: v.optional(
    v.array(
      v.object({ sourceReference: v.string(), noteIds: v.array(v.number()) }),
    ),
  ),
  contentHash: v.string(),
  provenance,
};

/** Which chapters a translation has, so menus don't load chapter text. */
export const translationBook = {
  translationId: v.id("translations"),
  bookKey: v.string(),
  bookOrder: v.number(),
  chapters: v.array(v.number()),
};

/** A resumable run's checkpoint and counts. */
const runProgress = {
  status: v.union(
    v.literal("running"),
    v.literal("completed"),
    v.literal("completedWithFailures"),
    v.literal("failed"),
  ),
  chapters: v.array(v.object({ bookKey: v.string(), number: v.number() })),
  /** Checkpoint: chapters before this index are finished or logged as failed. */
  nextIndex: v.number(),
  imported: v.number(),
  unchanged: v.number(),
  failed: v.number(),
  startedAt: v.number(),
  updatedAt: v.number(),
  errorSummary: v.optional(v.string()),
};

export const importRun = {
  translationCode: v.string(),
  ...runProgress,
};

export const importFailure = {
  runId: v.id("importRuns"),
  chapterKey: v.string(),
  sourceUrl: v.string(),
  error: v.string(),
  at: v.number(),
};

/** One verse of the translation, or a short run of them in one chapter. */
export const passageKind = v.union(v.literal("verse"), v.literal("context"));

/** What a passage writer is given. */
export const passageInput = {
  /** Stable, deterministic chunk key: `lib/passages/chunk.ts`. */
  key: v.string(),
  kind: passageKind,
  translationId: v.id("translations"),
  startVerseKey: v.string(),
  endVerseKey: v.string(),
  verseIds: v.array(v.id("verses")),
  searchText: v.string(),
  contentHash: v.string(),
  chunkingVersion: v.string(),
};

export const passage = {
  ...passageInput,
  /**
   * The passage's book and testament, for search filters. The writer sets them
   * from the passage's verses. Optional only until rows written before P4.2
   * are backfilled (`searchFilters:backfill`).
   */
  bookKey: v.optional(v.string()),
  testament: v.optional(testament),
};

/**
 * A published link from one canonical verse to a verse or a run of verses, in
 * the dataset's direction. Every edge points at the chapter import it came
 * from, which holds its provenance.
 */
export const crossReference = {
  sourceVerseId: v.id("verses"),
  targetStartVerseId: v.id("verses"),
  /** Equals the start for a single verse. */
  targetEndVerseId: v.id("verses"),
  dataset: v.string(),
  /** As supplied by the dataset. Its meaning is not documented; it may be negative. */
  score: v.optional(v.number()),
  relationType: v.union(v.literal("published"), v.literal("semantic")),
  /** Position in the dataset's list for the source verse, from 0. */
  rank: v.number(),
  /** Provenance: the chapter import that wrote this edge. */
  importId: v.id("crossReferenceChapters"),
};

/** One imported chapter of a cross-reference dataset, and where it came from. */
export const crossReferenceChapter = {
  dataset: v.string(),
  bookKey: v.string(),
  number: v.number(),
  /** The dataset's own SHA-256 of its whole content, as the payload gave it. */
  datasetVersion: v.string(),
  /** Covers the parsed chapter and how each reference resolved. */
  contentHash: v.string(),
  edges: v.number(),
  quarantined: v.number(),
  provenance,
};

/** Why a reference was quarantined instead of stored as an edge. */
export const quarantineReason = v.union(
  /** An unknown field, a book outside the canon, or a bad number. */
  v.literal("invalidReference"),
  /** `endVerse` is not after `verse`: the range's end chapter is not given. */
  v.literal("crossChapterRange"),
  /** No canonical verse has the source verse's key. */
  v.literal("unknownSourceVerse"),
  /** No canonical verse has the target's key. */
  v.literal("unknownTargetVerse"),
  /** No canonical verse has the key of the range's last verse. */
  v.literal("unknownTargetEnd"),
  /** The same target is listed again for the same verse. */
  v.literal("duplicate"),
);

/** A reference the importer could not resolve. Nothing is guessed for it. */
export const crossReferenceQuarantine = {
  importId: v.id("crossReferenceChapters"),
  dataset: v.string(),
  /** The source verse in the dataset's numbering, written as a canonical key. */
  sourceKey: v.string(),
  rank: v.number(),
  /** The reference exactly as the dataset gave it, as JSON. */
  reference: v.string(),
  reason: quarantineReason,
};

export const crossReferenceRun = {
  dataset: v.string(),
  ...runProgress,
};

export const crossReferenceFailure = {
  runId: v.id("crossReferenceRuns"),
  chapterKey: v.string(),
  sourceUrl: v.string(),
  error: v.string(),
  at: v.number(),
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

/** What the vector writer is given. */
export const embeddingInput = {
  passageId: v.id("passages"),
  modelConfigId: v.id("embeddingModels"),
  contentHash: v.string(),
  vector: v.array(v.float64()),
};

export const embedding = {
  ...embeddingInput,
  /**
   * `<modelConfigId>:<bookKey>` and `<modelConfigId>:<testament>`. A vector
   * filter can only test fields one at a time, so each scope names the model
   * too: filtering on one still keeps the search to one model. The writer sets
   * them; optional only until older rows are backfilled.
   */
  bookScope: v.optional(v.string()),
  testamentScope: v.optional(v.string()),
};

/**
 * A small record of each stored vector, so checking coverage does not read the
 * vectors themselves. Written and deleted with the vector.
 */
export const embeddingRecord = {
  passageId: v.id("passages"),
  modelConfigId: v.id("embeddingModels"),
  /** The passage hash the vector was made from. */
  contentHash: v.string(),
};

export const embeddingJob = {
  modelConfigId: v.id("embeddingModels"),
  translationId: v.id("translations"),
  /** Which passages get vectors. */
  kinds: v.array(passageKind),
  status: v.union(
    v.literal("pending"),
    v.literal("running"),
    v.literal("paused"),
    v.literal("completed"),
    v.literal("failed"),
  ),
  /** Checkpoint: passages up to and including this key are done. */
  cursor: v.optional(v.string()),
  /** Passages that needed a vector when the job started. */
  total: v.number(),
  /** Vectors written. */
  processed: v.number(),
  /** Steps that failed after their retries. */
  failed: v.number(),
  /** Times the job was started or resumed. */
  attempts: v.number(),
  /** Tokens the provider reported, for cost. */
  tokens: v.number(),
  /** Pause after this many vectors, for a measured trial batch. */
  maxVectors: v.optional(v.number()),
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

/**
 * One shard's search counts for one UTC hour (ADR 0015, P8.3). Counts only:
 * no query, visitor, address or result is kept.
 */
export const searchMetric = {
  /** Start of the UTC hour, in milliseconds. */
  hour: v.number(),
  /** Spreads one hour's writes over several rows, so searches don't conflict. */
  shard: v.number(),
  searches: v.number(),
  /** Answered as a reference, with no ranking. */
  references: v.number(),
  /** Ranked with keyword and vector results. */
  hybrid: v.number(),
  /** Ranked with keyword results only, and why vectors were unavailable. */
  keywordOnly: v.object({
    noActiveModel: v.number(),
    embeddingFailed: v.number(),
    embeddingLimit: v.number(),
  }),
  /** Answered, with nothing found. */
  empty: v.number(),
  /** Queries or references refused with a reason, as too long or not found. */
  refusedQueries: v.number(),
  /** Searches that threw after their limits, so the page said it failed. */
  failures: v.number(),
  /** Tokens billed for query vectors. */
  queryTokens: v.number(),
  /** Searches per latency bucket (`lib/search/metrics.ts`). */
  latency: v.array(v.number()),
};
