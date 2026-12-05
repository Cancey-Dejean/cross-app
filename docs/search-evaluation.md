# Search evaluation

How search quality is measured (plan section 12), and the baselines recorded so far. The decisions behind it are in [ADR 0009](decisions/0009-search.md).

## The query set

[`evaluation/search-queries.json`](../evaluation/search-queries.json) holds 34 queries, each with the passages a good search should find:

- **Kinds of query:**
  - exact references (4);
  - keywords and phrases (7);
  - questions (7);
  - topics and stories (12);
  - ambiguous single words (2);
  - queries meant to find nothing (2).
- **Plan seeds:** all six seeds from plan section 12 are included: pork, forgiving others, anxiety, loving enemies, `John 3:16` and `swine`.
- **Grades:** 3 means it answers the query directly, 2 means closely related, and 1 means useful context. References use BSB numbering.
- **Status: draft.** The set was drafted in P4.6 and is not yet reviewed by a person. The judgments are not exhaustive: a search can find a good passage that the set does not list, and is then scored as if it had missed. When the set is reviewed, set `status`, `reviewedBy` and `reviewedOn` in the file.

## Metrics

Results and judgments are compared as verse spans read from their references (`convex/lib/search/evaluation.ts`). A result meets a judgment if they share a verse.

- **Recall@10:** the share of relevant judgments (grade 2 or 3) met by the top 10.
- **MRR:** the mean of 1 / rank of the first relevant result, counting 0 when none is in the top 10.
- **nDCG@10:** gains of 2^grade − 1, discounted by log₂(rank + 1), divided by the best possible score for that query's judgments. Each judgment is credited once, to the first result that meets it. Ten slices of one passage are not ten answers.
- **Duplicate rate:** the share of the top 10 that share a verse with a better-ranked result. It is averaged over queries that returned results.
- **Latency:** p50 and p95, nearest rank, of the time inside the evaluation action for each search. It leaves out the network and the limit check. The first query includes any cold start.

Queries with no judgments do not count toward recall, MRR or nDCG. The report says how many of them still returned results.

## Running it

```bash
node scripts/evaluate-search.mjs --label baseline
```

- **Where it runs:** on the dev deployment in `.env.local`. Options after `--` go to `convex run`, such as `--prod`.
- **What it does:** it runs `searchEvaluation:run`, the same path as the public search without its limits. It saves the report in `evaluation/reports/`.
- **Cost:** searches only read data. When a model is active, each text query is embedded once, which is about 30 OpenAI requests a run.

## Comparing models

Before a model is marked `ready`, `node scripts/validate-model.mjs --model <id>` runs the same set on it and on what search serves now, query by query, and applies the gates in [ADR 0013](decisions/0013-embedding-migration.md#validation-p72). It needs the owner's approval: about 60 OpenAI requests a run once coverage is complete. `searchEvaluation:run` reads the active model once per run, so a whole run stays on one model.

After `embeddingCutover:activate` switches search to the new model, run `scripts/evaluate-search.mjs` again and compare it with the validation report. If it falls short, `embeddingCutover:rollback` switches back.

## Baselines

| Date (UTC) | Dataset | Mode | Recall@10 | MRR | nDCG@10 | Duplicates | p50 | p95 |
|---|---|---|---|---|---|---|---|---|
| 2026-12-04 | v1, draft | Keyword only | 0.530 | 0.611 | 0.501 | 0.000 | 163 ms | 284 ms |

### Keyword-only baseline, 2026-12-04

[The report](../evaluation/reports/2026-12-04-keyword-baseline.json) is from the dev deployment, run with the owner's approval.

- **Corpus:** the full BSB, with 36,519 passages and ranking version 1.
- **Mode:** no model was active, so 30 text queries ran keyword only and 4 resolved as references. Nothing was sent to OpenAI.
- **Dataset:** the set was still a draft.

| Kind | Queries | Recall@10 | MRR | nDCG@10 | p50 | p95 |
|---|---|---|---|---|---|---|
| Reference | 4 | 1.00 | 1.00 | 1.00 | 76 ms | 284 ms |
| Keyword | 7 | 0.80 | 1.00 | 0.79 | 179 ms | 186 ms |
| Topic | 12 | 0.57 | 0.65 | 0.52 | 180 ms | 205 ms |
| Ambiguous | 2 | 0.20 | 0.35 | 0.12 | 148 ms | 150 ms |
| Question | 7 | 0.01 | 0.01 | 0.01 | 195 ms | 389 ms |
| No result | 2 | | | | 32 ms | 170 ms |

What it shows:

- **References:** all four resolve exactly, first and alone.
- **Duplicates:** none, as deduplication intends.
- **Phrases:** phrases from the text rank well: “mustard seed”, “Jesus wept”, “love is patient” and “The Lord is my shepherd” all find their passage first.
- **Questions:** questions almost all fail. Common words such as “what”, “say” and “about” match verses like Job 22:13 and Matthew 16:15. This is the case search by meaning is for. Removing question words is not done, because normalization keeps every word (P4.1).
- **Words the text doesn't use:** keyword search misses stories told in other words. “Prodigal son” finds songs, since Convex search treats the last word as a prefix. “Abraham sacrifices Isaac” finds genealogies, not Genesis 22.
- **Swine and pigs:** “swine” finds only Matthew 7:6 and Isaiah 66:17, the two BSB verses with the word (recall 0.17). “Pigs” does better (0.42). An alias would help keyword search, but the decision waits for the hybrid baseline.
- **Queries meant to find nothing:** one of the two still returned 30 results. “Best pizza in New York” matches “best”, “new” and “in”. Keyword search has no relevance floor.

Next: a hybrid baseline after the full embedding run (P3.4), on a set the owner has reviewed.
