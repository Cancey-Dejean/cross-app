# 0004: Replaceable, versioned embeddings

Status: Accepted, 2026-11-29

## Decision

- Start with OpenAI `text-embedding-3-small` at 1,536 dimensions, behind the `EmbeddingProvider` interface (plan section 7). Built in Phase 3.
- Each dimension size has its own table (`embeddings_1536`). Vector searches filter by model configuration, so models are never mixed.
- The active model is stored in `searchConfig`, not in environment variables. Keys stay on the server.
- Provider, model, dimensions, revision, preprocessing version, chunking version and content hash are stored with generated data. OpenAI lists no dated snapshot for this model, so `revision` is our own label.

## Adapter (P3.1)

- The OpenAI adapter calls `POST /v1/embeddings` with `fetch`, not the SDK, so no dependency is added. It sends `model`, `input`, `dimensions` and `encoding_format: "float"`.
- The interface differs from plan section 7 in one way: both methods return the billed token count with the vectors, because jobs must record usage.
- The factory builds a provider only for a configuration that matches an entry in `ALLOWED_MODELS` on all five identity fields. The first entry's `revision` is `2026-12-03` and its `preprocessingVersion` is `1`. The key comes from `OPENAI_API_KEY` in the Convex environment.
- A call sends 1 to 256 non-blank texts. The API allows 2,048; 256 keeps a response near 8 MB of JSON.
- Vectors are placed by `index`, because the API reference does not promise input order. A response is refused if its `model` differs from the request, if it has the wrong number of vectors, a repeated or out-of-range index, a vector that is not 1,536 finite numbers, or no token count. These refusals are not retryable: asking again would pay for the same tokens.
- One call is one request. The caller decides whether to retry with `withRetry` (now `convex/lib/retry.ts`, shared with the importer): 429, 5xx and network failures are retryable, and `Retry-After` is respected. Search queries can then fail fast while indexing jobs retry.
- The vector rule (`assertVector`) is shared by the adapter and `upsertEmbedding1536`.
- **Unverified:** the API reference read on 2026-12-03 does not document the error body, rate-limit headers or the exact `model` string in a response. The model check assumes the response echoes `text-embedding-3-small`. Confirm with one real request before the first batch.

## Registry and vector search (P3.2)

- `registerModel` accepts only an allowlisted identity and takes the routing key from the allowlist. Vectors cannot be written for a retired model or one that is no longer allowlisted.
- `activateModel` sets `searchConfig.activeModelConfigId` only for a `ready`, allowlisted model, and moves the old value to `previousModelConfigId`. Nothing marks a model `ready` yet: that waits for the coverage check in P3.4. (Replaced in P7.3 by `embeddingCutover:activate`, which checks coverage again before switching; ADR 0013.)
- All vector searches go through `nearestPassages` (`convex/lib/embeddings/registry.ts`). It takes one model, checks the query vector against that model's dimensions, and filters the vector index on `modelConfigId`, or on a book or testament scope that also names the model (ADR 0009). When results are turned into passages, any row from another model is dropped as a second guard.
- A search request reads the active model once (`embeddingSearch.activeModel`), embeds its query with that model and searches with the same model, so it stays on one model if another is activated meanwhile.
- `embeddingSearch.nearest` searches a named model, including one that is still `building`, for checks and evaluation (plan section 10, step 5).

## Passages (P3.3)

- Each chapter of each translation gets a `verse` passage for every verse of the translation, and `context` passages of a few verses (`convex/lib/passages/chunk.ts`, `CHUNKING_VERSION` 1). A combined verse is one passage that covers both canonical verses.
- Context passages never cross a section (the verses between two headings) or a chapter. A section of up to 8 verses is one passage; a single-verse section has none. A longer section is split at the source's paragraph breaks into runs of at most 8. A paragraph longer than 8 is split into evenly spaced windows that overlap by about 2 verses. A run shorter than 3 takes in the verses just before it (or after it, at the start of a section). These sizes are a starting point; the search evaluation in Phase 4 should test them.
- A key is the translation's own reference: `MRK.7.1` for a verse, `MRK.7.1-MRK.7.8` for a context passage. The same chapter always gives the same keys, so a rebuild updates the same records.
- `contentHash` is the SHA-256 of the passage text alone. A vector stays valid while its passage's text is unchanged, even if the chunking version or verse mapping changes. A vector whose hash differs from its passage's is out of date; P3.4 redoes it.
- Importing a chapter rebuilds its passages in the same transaction. `passages:rebuild` does the same for chapters already stored, a few per step, reading only the database. A passage that is no longer built is deleted with its vectors, for every model.
- Passages are built for every imported translation, because keyword search (Phase 4) searches each translation's passages. Which passages get vectors is decided in P3.4.

## Embedding jobs and coverage (P3.4)

- A job covers one model, one translation and the passage kinds named (`embeddingJobs:start`). It first measures coverage and records how many passages need a vector as its `total`. Only one job per model and translation can be running or paused at a time.
- Each step reads the next 64 passages after the cursor in key order, skips those that already have a current vector, and sends the rest to the provider in one request, with retries for rate limits and server errors (`withRetry`). One mutation then writes the vectors, adds the reported tokens and moves the cursor. A step that finds the cursor already moved writes nothing, so a repeated step cannot write twice.
- A step that fails after its retries marks the job `failed` and keeps the cursor. `embeddingJobs:resume` carries on from there. `pause` stops a running job after the step in progress.
- `maxVectors` pauses a job after that many vectors, so storage can be measured on a small batch first. `resume` with `maxVectors: null` removes the limit.
- A passage whose text changed while it was being embedded gets no vector from that step. Coverage reports it, and the next job redoes it.
- Corpus (owner's decision, 2026-12-03): BSB only, both `verse` and `context` passages. Other translations reach search through the canonical verse mapping. Our estimate for this is about 36,000 vectors and 450 MB, above the free plan's remaining space; the trial batch measures the real size first.
- The text sent for a passage is its `searchText` (`preprocessingVersion` 1, `lib/embeddings/preprocess.ts`).
- Every vector has a small `embeddingRecords` row (passage, model, hash), written and deleted with it by `lib/embeddings/store.ts`, the only writer of vectors. Coverage and the skip check read these rows. A vector row holds 1,536 numbers, so reading vectors to check coverage would cost about as much database I/O as writing them.
- `embeddingCoverage:check` counts current, out-of-date and missing vectors for a scope, with a few example keys. `embeddingCoverage:markReady` marked a `building` model `ready` only when every passage in scope had a current vector, and there was at least one. P7.2 replaced it with `embeddingMigration:validate`, which checks the same coverage over everything search reads and adds the quality gates ([ADR 0013](0013-embedding-migration.md#validation-p72)).

## Risk

A full corpus may exceed the Convex free plan's search storage ([estimate](../sources-and-limits.md#convex-limits)). Measure before the full backfill.
