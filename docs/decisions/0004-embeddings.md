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

## Risk

A full corpus may exceed the Convex free plan's search storage ([estimate](../sources-and-limits.md#convex-limits)). Measure before the full backfill.
