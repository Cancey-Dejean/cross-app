# 0013: Embedding model migration

Status: Proposed for P7.1 ([issue 45](https://github.com/Cancey-Dejean/cross-app/issues/45)), 2026-12-04. It follows plan section 10, steps 1 to 3: register the new model as `building`, use a compatible index, and backfill while the current model serves search. Validation (P7.2), activation, rollback and cleanup (P7.3) come later. It builds on [ADR 0004](0004-embeddings.md).

## Target model (P7.1)

- Owner's choice (2026-12-04): OpenAI `text-embedding-3-large`, shortened to 1,536 numbers with the API's `dimensions` parameter. It is the second entry in `ALLOWED_MODELS` (`convex/lib/embeddings/factory.ts`), with `revision` `2026-12-04` (our own label, as in ADR 0004) and `preprocessingVersion` `1`.
- The same size means the same table and vector index (`embeddings_1536`), so no schema change or new index is needed. Its vectors still cannot be compared with `text-embedding-3-small`'s: every vector search names one model and filters on it (ADR 0004), and the book and testament filters name the model too.
- The guide says both models can be shortened this way "without the embedding losing its concept-representing properties". The guide's price table gives about 9,615 pages per dollar for the large model at about 800 tokens a page: about US$0.13 per million tokens, against US$0.02 for the small one. At the trial batch's 50 tokens a passage, the BSB corpus (36,519 passages) is about 1.8 million tokens, about US$0.24. Check the pricing page again before a run.
- Choosing it as the target does not make it better for this corpus. P7.2 compares the two on the search evaluation before either is activated.

## Backfill (P7.1)

- `embeddingMigration:startBackfill` takes the target's identity, registers it as `building` (or finds it), and starts an ordinary embedding job (ADR 0004, P3.4) over everything search reads: the BSB's `verse` and `context` passages (`searchCorpus`, from `SEARCH_TRANSLATION` and `SEARCH_KINDS`). The scope is fixed so that the target cannot be built over less than the active model serves.
- It refuses the model search uses now, a retired model and one that is not allowlisted. It works before any model is active (the first build is the same job). Starting it again finds the same target, and the job skips passages that already have a current vector.
- `maxVectors` pauses the job for a measured trial batch. The job is then carried on with `embeddingJobs:resume`, and a failed job resumes from its last checkpoint, as before.
- `embeddingMigration:status` lists the model's jobs and its coverage of the same corpus, and says whether search uses it. It reads the small `embeddingRecords` rows, never the vectors.
- The target becomes neither `ready` nor active. `embeddingCoverage:markReady` still exists, but P7.2 adds the gates that must pass first.

## Why search stays available

- A search request reads the active model once and embeds its query with that model (`search.ts`); the backfill never changes `searchConfig` or the active model's status.
- The vector index holds both models' vectors. Each search filters on the active model, or on a book or testament scope that names it, and `embeddingSearch.hits` drops any row from another model as a second guard.
- The backfill's requests go to the target model and are retried inside the job; a failing target marks only its job `failed`. One request at a time keeps its share of the account's rate limits small. If a search query's embedding is refused anyway, search falls back to keyword results and says so (ADR 0009).
- A job runs one batch of up to 64 passages at a time, so it adds little database load while search runs.
- Tested in `tests/convex/migration.test.ts`, where every vector the fake returns for the target is the query's own vector: a target vector reaching a search would tie for the best match. Ranked results are identical before, during (a paused trial batch) and after the backfill, within a book or testament, through the public search, and when the target's requests fail. The test fails when the model filter is removed from the vector search.

## Commands

Each costs money and storage, so each needs the owner's approval on the cloud.

```bash
npx convex run embeddingMigration:startBackfill '{"provider":"openai","model":"text-embedding-3-large","dimensions":1536,"revision":"2026-12-04","preprocessingVersion":"1","maxVectors":500}'
npx convex run embeddingMigration:status '{"modelConfigId":"<target id>"}'
npx convex run embeddingJobs:resume '{"jobId":"<job id>","maxVectors":null}'
```

## Not yet verified

- That a reply for `text-embedding-3-large` names that model exactly: the adapter refuses any other name. Confirm with the trial batch.
- Storage: a second full set of vectors is another estimated 450 MB, on top of the first model's, which does not fit the free plan yet ([capacity risk](../sources-and-limits.md)). Measure with the trial batch first.
- The account's rate limits for the large model, and whether a backfill's requests count against the same allowance as search queries.
- The dev deployment has no active model yet: the first model's full run waits on the same storage plan, so search there still runs in keyword mode. The guarantee above is tested, not yet observed on the cloud.
