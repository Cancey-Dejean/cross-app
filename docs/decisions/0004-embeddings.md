# 0004: Replaceable, versioned embeddings

Status: Accepted, 2026-11-29

## Decision

- Start with OpenAI `text-embedding-3-small` at 1,536 dimensions, behind the `EmbeddingProvider` interface (plan section 7). Built in Phase 3.
- Each dimension size has its own table (`embeddings_1536`). Vector searches filter by model configuration, so models are never mixed.
- The active model is stored in `searchConfig`, not in environment variables. Keys stay on the server.
- Provider, model, dimensions, revision, preprocessing version, chunking version and content hash are stored with generated data. OpenAI lists no dated snapshot for this model, so `revision` is our own label.

## Risk

A full corpus may exceed the Convex free plan's search storage ([estimate](../sources-and-limits.md#convex-limits)). Measure before the full backfill.
