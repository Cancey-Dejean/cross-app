# 0009: Search

Status: Accepted for P4.1 to P4.6, following plan sections 8, 11 and 12. Later Phase 4 work adds sections here.

## References and queries (P4.1)

- A query that is only a reference, such as `John 3:16`, `Jn 3:16-18`, `Rom 14`, `John 3:16–4:2` or `Jude 3`, is resolved directly, before any other search. A query with any other words, such as `John 3:16 love`, is text (`convex/lib/search/reference.ts`).
- Book names: each book's title, source code and slug, plus common abbreviations listed in `convex/lib/search/books.ts`. A leading ordinal may be a digit, a word or a Roman numeral (`1 John`, `First John`, `I John`, `1john`). Every name maps to one book; building the table fails if two books share one. A book name alone is not a reference.
- In a one-chapter book (Obadiah, Philemon, 2 John, 3 John, Jude), a single number is a verse: `Jude 3` is Jude 1:3.
- Ranges: verses (`John 3:16-18`), across chapters (`John 3:16–4:2`) and whole chapters (`Romans 14-15`). `Romans 14-15:3` is refused: a range that ends on a verse needs a starting verse. Any dash may separate a range, and `.` may separate chapter and verse.
- Resolution (`convex/lib/search/resolve.ts`) reads canonical verses. A verse resolves if any approved translation has it, so Mark 7:16 resolves with the WEB imported, though the BSB leaves it out. When a reference cannot resolve, the result says why: the book's chapter count, the chapter's verse count, that no translation has the verse, or that the passage is over 200 verses (Psalm 119 has 176).
- Queries are 2 to 200 characters, counted as characters a reader sees, and need a letter or a digit. Normalization changes only the form: Unicode form (NFKC), curly quotes and apostrophes, control characters and spacing. No word is dropped, so "not", "no", "never" and "without" stay (`convex/lib/search/query.ts`).
- Search is built for English. Other languages are neither detected nor refused.
- Not yet: the curated aliases in plan section 8 (pork, swine, pig) wait for the evaluation in P4.6 to show they help.

## Retrieval (P4.2)

- `search:candidates` (`convex/search.ts`) takes a checked text query and filters, and returns keyword and vector candidates, best first in each. Ranking them together is P4.3. It reads the active model once, so one request never mixes models.
- Both channels search the BSB passages, verse and context alike (`convex/lib/search/corpus.ts`), so their candidates are the same passage records.
- 40 candidates per channel by default, inside the plan's 30 to 50; a caller may ask for 1 to 256, the most a Convex vector search returns.
- Filters: one testament, one book, or both. A book decides its testament, so the Old Testament with Mark finds nothing without searching. An unknown book code is refused.
- Filters apply inside each index, so a filter never leaves a channel short of candidates. Passages store `bookKey` and `testament` for the full-text index. A Convex vector filter can test one field at a time (only "or" and "equals"), so each vector stores `bookScope` and `testamentScope`, such as `<model>:MRK` and `<model>:new`. Every vector filter names the model this way, and results from another model are still dropped afterwards.
- The writers set these fields from the passage's verses, and refuse a passage whose verses are in two books. Rows stored before P4.2 get them from `searchFilters:backfill`, or for passages from rebuilding them. The fields stay optional until dev is backfilled.
- Keyword search reads the first 16 words of the query, the most Convex full-text search uses. The vector channel embeds the whole query, with the same preprocessing version as the passages (`queryText`).
- If no model is active, or the query cannot be embedded (no key, a provider error), the vector channel reports `unavailable` with the reason and keyword candidates still come back: plan step 10's degraded mode. The warning logged names the error, never the query.

## Ranking, deduplication and fallback (P4.3)

- `search:ranked` (`convex/search.ts`) runs both channels, ranks their candidates together, folds overlapping passages, and returns at most 30 results.
- Ranking is reciprocal rank fusion (`convex/lib/search/rankFusion.ts`): each channel adds `weight / (60 + rank)`, ranks counted from 1, because keyword and vector scores cannot be compared. Weights start equal; P4.6 tunes them. Ties go to the better single rank, then to keyword matches, then to the passage id, so the same candidates always give the same order. Results carry the ranking version (`1`). The stored `searchConfig.rankingConfigVersion` is not read yet; it will choose between versions once there is more than one.
- Deduplication (`convex/lib/search/deduplicate.ts`) walks the ranked list and keeps a passage only if it shares no canonical verse with one kept before it. The better-ranked passage wins, whether it is a verse or a contextual passage, and lists the keys it absorbed, so the page can mark the verses that matched inside a longer passage. Comparing canonical verses also removes the same verses in another translation.
- Each result says which channels found it: `hybrid`, `keyword` or `semantic`. This is not a measure of certainty. The fused score is kept for evaluation and is never shown.
- Paging: all results, at most 30, come back at once, and the page shows them a few at a time. Nothing stores the query to serve later pages, which keeps private questions out of the database.
- Degraded mode: if the query cannot be embedded or no model is active, `mode` is `keyword` and `degradedReason` says which. The results are the keyword candidates in their own order, deduplicated the same way.

## Search pages (P4.4)

- Two public functions, and only these (tested): the action `search:search` for the pages, and the query `search:reference`, which the landing page calls on the server for its featured passage. Every other search function is internal. `search:search` is limited (P4.5).
- `search:search` resolves a reference first and ignores the filters for it, since a reference names its own book. Anything else goes through `search:ranked`. The answer is an invalid query, a reference that was not found (with the reason), or results with their mode: `hybrid`, `keyword` or `reference`.
- A reference is shown from the BSB unless another approved translation has more of its verses: Mark 7:16 comes from the WEB. Each result carries its exact passage text, its translation, the verses to mark and a link to the reader at its first verse. Nothing is generated.
- Hybrid results are grouped by how they were found. **Direct passages** were found by keyword search, alone or with search by meaning, so they use the searched words. **Related passages** were found by meaning alone. Keyword-only results sit under **Keyword matches**, and a reference under **Reference**.
- The address holds the whole state: `q`, testament `t`, book `b`, open passage `p`, `read` for the narrow-screen panel, and `all` after Show more. Back and forward move through it. A new search clears the rest, and choosing a filter closes the open passage.
- Searches run from the browser, not while the page renders, and `/search` is not indexed. A narrow screen opens a passage in a bottom panel; from 1024px the chapter shows beside the results, with the matched verses marked.
- Announcements: one status line gives the count and mode (“2 passages, keyword only”), the results region is `aria-busy` while searching, and errors are alerts.
- A rate-limited search shows the wait from a `ConvexError` with `{ code: "rate-limited", retryAfterSeconds }` (`convex/lib/search/errors.ts`), which `/api/search` passes on as a 429 since P8.2 ([ADR 0015](0015-security-and-cost-controls.md)).
- Each result has **Compare** (P5.2), which opens [the comparison](0008-ingestion-and-reader.md#comparison-phase-5-p52) at its marked verses. Cross-references wait for the graph (Phase 6); **Open chapter** stays until then.
- The landing page says questions and topics are sent to OpenAI. In the code, only a text query that is not a reference is embedded, and only while a model is active.

## Protecting the search (P4.5)

- Limits use the Convex rate limiter component (`@convex-dev/rate-limiter`, installed in `convex/convex.config.ts`), configured in `convex/lib/search/limits.ts`. Each public search first runs `searchLimits:admitSearch`, which takes one search from each token bucket:
  - **Each visitor:** 10 at once, then 20 a minute (one every 3 seconds).
  - **Each IP address** (P8.2, [ADR 0015](0015-security-and-cost-controls.md)): 30 at once, then 60 a minute, when the web app knows the address.
  - **Everyone together:** 600 a minute, in 10 shards so busy minutes don't conflict.
  Past any, it throws `rate-limited` with the wait in whole seconds, at least 1, and the page says how long. A refused search is undone in full, so it costs the visitor nothing.
- A visitor is a random id the browser keeps in session storage for one tab (`src/lib/visitor.ts`). It ends with the tab and says nothing about the person. It is not a security boundary: a caller can send a new id each time. The shared limits are what bound cost. Since P8.2, browsers search through `/api/search`, which adds a keyed hash of the IP address, and Convex answers only that server ([ADR 0015](0015-security-and-cost-controls.md)).
- Query embeddings, the only part that costs money per search, have their own shared limit: 300 a minute, in 5 shards. Past it, search goes on with keyword results and says so, as when the provider fails (`degradedReason: "embedding-limit"`). References never embed. The internal `search:candidates` and `search:ranked`, used for evaluation, are not counted.
- A query embedding gets 5 seconds and a 200 KB response; past either, search goes on with keyword results. Batch embedding keeps its 60 seconds.
- Input bounds: a raw query over 2,000 characters is refused before it is normalized. Then the 2 to 200 character rule applies. Filters are checked as before, and the visitor id must be a UUID.
- Keys stay on the server. Only Convex functions read `OPENAI_API_KEY`, from their environment. A test checks that the web app's code never names it and that no `NEXT_PUBLIC_` variable holds a key, secret or token.
- No query is stored or logged. Limit rows hold only the limit's name, the visitor id or the address's keyed hash, a value and a time. Tests check that a search adds no rows to the app's tables and logs nothing of the query, even when embedding fails. A daily cron deletes limit rows created more than a day ago (`convex/crons.ts`). Every limit refills within a minute, so this only clears old visitor ids.
- `search:reference` is a query, so it cannot count against limits. It reads a few rows and calls no provider.
- Per-IP limits, timeouts and the cost ceiling are in [ADR 0015](0015-security-and-cost-controls.md) (P8.2). Budget alerts are set in each provider's dashboard with production (P8.1); usage monitoring is P8.3.

## Evaluation (P4.6)

- A query set with graded judgments (`evaluation/search-queries.json`) is scored by `searchEvaluation:run`. It is internal and runs the public search's path without its limits. `scripts/evaluate-search.mjs` saves each report in `evaluation/reports/`. Method and results are in [the search evaluation](../search-evaluation.md).
- Metrics: Recall@10, MRR, nDCG@10, duplicate rate, and p50/p95 latency inside the action. Results and judgments are compared as verse spans. Each judgment is credited once, so slices of one passage are not counted as several answers.
- The set is a draft until a person reviews it, and every report records the set's status. Quality thresholds wait for a reviewed set and a hybrid baseline, as plan section 12 says. Fixed targets already hold: exact references resolve, and no verse is generated.
- The curated aliases (pork, swine, pig) and the fusion weights stay as they are until a hybrid baseline exists. That needs the full embedding run (P3.4).

