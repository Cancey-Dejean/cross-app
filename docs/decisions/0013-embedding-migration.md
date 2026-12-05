# 0013: Embedding model migration

Status: Proposed for P7.1 ([issue 45](https://github.com/Cancey-Dejean/cross-app/issues/45)), P7.2 ([issue 46](https://github.com/Cancey-Dejean/cross-app/issues/46)) and P7.3 ([issue 47](https://github.com/Cancey-Dejean/cross-app/issues/47)), 2026-12-04. It follows plan section 10, steps 1 to 9: register the new model as `building`, use a compatible index, backfill while the current model serves search, check coverage and quality before the model is marked `ready`, then activate it, keep the old model for rollback, and delete old vectors only on purpose. It builds on [ADR 0004](0004-embeddings.md).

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
- The target becomes neither `ready` nor active: only `validate` marks it `ready` (below).

## Why search stays available

- A search request reads the active model once and embeds its query with that model (`search.ts`); the backfill never changes `searchConfig` or the active model's status.
- The vector index holds both models' vectors. Each search filters on the active model, or on a book or testament scope that names it, and `embeddingSearch.hits` drops any row from another model as a second guard.
- The backfill's requests go to the target model and are retried inside the job; a failing target marks only its job `failed`. One request at a time keeps its share of the account's rate limits small. If a search query's embedding is refused anyway, search falls back to keyword results and says so (ADR 0009).
- A job runs one batch of up to 64 passages at a time, so it adds little database load while search runs.
- Tested in `tests/convex/migration.test.ts`, where every vector the fake returns for the target is the query's own vector: a target vector reaching a search would tie for the best match. Ranked results are identical before, during (a paused trial batch) and after the backfill, within a book or testament, through the public search, and when the target's requests fail. The test fails when the model filter is removed from the vector search.

## Validation (P7.2)

`embeddingMigration:validate` takes the target and the evaluation set, and marks the target `ready` only when every gate passes (`convex/lib/embeddings/gates.ts`). It never lowers a status, and never changes `searchConfig`.

- **Coverage first:** every passage search reads must have a vector made from its present text, and there must be at least one. If not, the set is not run and nothing is sent to OpenAI: the report lists a few passages that need a vector.
- **Catch-up:** a passage whose text changed after the backfill has a stale vector, which fails coverage. Running `startBackfill` again is the catch-up: its job embeds only stale and missing passages. Passages deleted at the source take their vectors with them (`deleteEmbeddingsOf`). A job still pending or running makes `validate` refuse, so coverage is not measured mid-job.
- **Compared with what search serves now:** the active model, or keyword search alone before one is active. Each query runs on both, taking turns to go first so that a slow moment or a cold start does not fall on one side. Search pins the model for evaluation only; the public search always reads the active one.
- **Gates:**
  - `errors`: no text query fell back to keyword search with the target.
  - `references`: every reference query resolved as a reference, with a relevant result first; a set without reference queries fails.
  - `recall`, `mrr`, `ndcg`: each at most 0.02 below what search serves now (owner's choice, 2026-12-04: 34 draft queries are a small, noisy sample).
  - `duplicates`: the duplicate rate at most 0.02 above.
  - `latency`: p95 at most 1.5 times the active model's. Against keyword search alone it is reported, not gated, because a query vector adds a request to the provider.
- **No fabricated verses:** results are passages read from the database, and labels are scored as verse spans. Nothing in validation writes scripture.
- **Draft set:** gates may pass on the draft query set (owner's choice, 2026-12-04). The report records its version and review status.
- **Cost:** the report gives the tokens the target's backfill jobs reported and each side's query tokens. Prices are not stored in code; convert them with the pricing page (about US$0.02 and US$0.13 per million tokens as of 2026-12-04).
- **A race:** the gates are measured in separate transactions from the status change. `setReady` refuses if search changed models meanwhile. Coverage can still change between the check and `ready`, so activation checks it again (below).

## Activation, rollback and cleanup (P7.3)

All in `convex/embeddingCutover.ts`.

- **Activation:** `activate` takes a `ready`, allowlisted model with no job pending or running, and checks its coverage of everything search reads again, because passages may have changed since validation. If coverage is incomplete, nothing changes and the result lists a few passages that need a vector. Otherwise `switchModel` sets `searchConfig.activeModelConfigId` in one transaction and keeps the model it replaces as `previousModelConfigId`, the rollback target. `switchModel` refuses if search changed models since the checks. It replaces `embeddingAdmin:activateModel`, which skipped the coverage check.
- **Requests in flight:** each search request reads the active model once and uses it for its query vector and its vector search (ADR 0004), so a request that started before the switch finishes on the model it started with.
- **Caches:** there is no query cache to namespace or invalidate (plan section 10, step 8). Search runs as a Convex action on every request; actions are not cached, and the search page keeps only the latest answer for the query on screen (`use-search.ts`). The landing page's sample passage is a reference lookup, which reads no vectors. Any cache added later must key on the model, its preprocessing version and the corpus.
- **Rollback:** `rollback` switches back to the rollback target, and the model it leaves becomes the new rollback target, so a rollback can be undone the same way. The old model's vectors are not kept current after activation: a passage that changes later gets a new vector for the active model only. So rollback checks the old model's coverage, and refuses if it is incomplete unless `allowIncomplete` is passed (owner's choice, 2026-12-04). Forced, search uses the old model at once: passages without a current vector are still found by keyword search, and the result lists a few for a catch-up with `embeddingJobs:start` (`startBackfill` refuses the active model).
- **Cleanup:** two deliberate steps (owner's choice, 2026-12-04), with no waiting period in code:
  - `retire` marks a model `retired`. It refuses the model that serves search, a model with a job pending or running, and the rollback target unless `endRollback` is passed, which also clears `previousModelConfigId`. A retired model gets no new vectors and cannot be activated or backfilled again. Retiring deletes nothing.
  - `cleanup` deletes a retired model's vectors and their records, 128 of each per transaction, and schedules the next batch until none are left. Running it again carries on. The model's record and its jobs stay, as history. Two new indexes (`by_model` on `embeddings_1536` and `embeddingRecords`) let it find a model's rows.
- **Monitoring after activation:** run `scripts/evaluate-search.mjs` on the newly active model and compare it with the validation report; watch the share of searches in `keyword` mode. Roll back if either falls short.
- **A smaller race:** activation checks coverage, then switches in a separate transaction. A passage changed in between keeps a stale vector until the next catch-up job; keyword search still finds it.
- Tested in `tests/convex/cutover.test.ts` with the same fixture and a fake OpenAI in which each model favors a different passage, so the first result shows which model answered: activation, a passage changed since validation blocking it until a catch-up, the first model replacing keyword search, refusals, rollback and undoing it, a forced rollback with a stale passage, retiring, and a cleanup over more than one batch that leaves the active model's vectors alone. The tests fail when activation skips the coverage check, when the switch forgets the replaced model, or when retiring ignores the rollback target.

## Commands

Each costs money, storage, or changes what visitors get, so each needs the owner's approval on the cloud. `retire` with `endRollback`, and `cleanup`, cannot be undone: the vectors would have to be embedded again.

```bash
npx convex run embeddingMigration:startBackfill '{"provider":"openai","model":"text-embedding-3-large","dimensions":1536,"revision":"2026-12-04","preprocessingVersion":"1","maxVectors":500}'
npx convex run embeddingMigration:status '{"modelConfigId":"<target id>"}'
npx convex run embeddingJobs:resume '{"jobId":"<job id>","maxVectors":null}'
node scripts/validate-model.mjs --model <target id> --label 3-large
npx convex run embeddingCutover:activate '{"modelConfigId":"<target id>"}'
npx convex run embeddingCutover:rollback '{}'
npx convex run embeddingCutover:retire '{"modelConfigId":"<old id>","endRollback":true}'
npx convex run embeddingCutover:cleanup '{"modelConfigId":"<old id>"}'
```

`validate-model.mjs` sends the committed query set and saves the report in `evaluation/reports/`. When coverage is complete, it embeds each text query once per model: about 60 OpenAI requests.

## Not yet verified

- That a reply for `text-embedding-3-large` names that model exactly: the adapter refuses any other name. Confirm with the trial batch.
- Storage: a second full set of vectors is another estimated 450 MB, on top of the first model's, which does not fit the free plan yet ([capacity risk](../sources-and-limits.md)). Measure with the trial batch first.
- The account's rate limits for the large model, and whether a backfill's requests count against the same allowance as search queries.
- The dev deployment has no active model yet: the first model's full run waits on the same storage plan, so search there still runs in keyword mode. The guarantee above is tested, not yet observed on the cloud.
- Activation and rollback on a deployment: tested with `convex-test` only. On the cloud, the two new indexes are built when the schema is pushed.
- How long the cleanup takes for a full set of vectors (about 290 batches for the BSB).
- Whether the tolerances suit real runs: none has been validated on a deployment, and the dev deployment's latency varies from run to run. Revisit them with the first real validation and after the owner reviews the query set.
