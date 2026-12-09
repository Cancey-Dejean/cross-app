# Implementation checklist

From the [implementation plan](../plan/bible-search-implementation-plan.md). Check an item only when it has been done and verified. Decisions are in the [decision records](decisions/README.md).

## Phase 0: Design

- [x] Study Desk designs approved ([review](design/review.md))

## Phase 1: Foundation

### P1.1 Sources, licenses and limits (#18)
- [x] Source format, licenses, Convex limits and OpenAI configuration researched ([report](sources-and-limits.md))
- [x] Owner's license decisions recorded in [ADR 0005](decisions/0005-source-allowlist.md): BSB, WEB and cross-references approved; KJV disabled

### P1.2 Checklist and decision records (#19)
- [x] Checklist and decision records written
- [x] Committed

### P1.3 App and tooling (#20)
- [x] Direct dependencies pinned, with the lockfile
- [x] Convex added
- [x] Environment template (`.env.example`)
- [x] No secrets committed (pattern scan of the added lines before committing)
- [x] Study Desk styles in the global stylesheet
- [x] App runs locally

### P1.4 Testing and CI (#21)
- [x] Lint and typecheck pass locally
- [x] Vitest, Playwright and axe checks pass locally
- [x] Test that `/designs` is missing from production
- [x] CI workflow written
- [x] CI passes on GitHub, using the Node version in `.nvmrc` (24); local runs used Node 26 ([pull request 59](https://github.com/Cancey-Dejean/cross-app/pull/59), 2026-11-29)

### P1.5 Convex schema (#22)
- [x] Tables and indexes from plan section 6, without the optional topic tables
- [x] Transactional upserts with duplicate tests (in-memory mock)
- [x] Schema pushed to a local deployment without an account
- [x] Schema deployed to the cloud development deployment of the `cross-ref-app` Convex project (2026-11-29, run by the owner)

## Phase 2: Scripture

### P2.1 License allowlist and translation metadata (#23)
- [x] Unapproved sources are rejected, with tests

### P2.2 Fixture and parser (#24)
- [x] The approved fixture (12 chapters) parses and is covered by tests

### P2.3 Identifiers and mappings (#25)
- [x] Missing numbers, different numbering, unknown books and exception handling tested (combined and alternate cases with synthetic records)

### P2.4 Resilient import (#26)
- [x] Retries, bounded concurrency, checkpoints, failure log, hashes and provenance, tested with a mocked source
- [x] Loading the fixture twice on a local backend changes nothing
- [x] Fixture loaded twice on the cloud development deployment: 12 imported, then 12 unchanged, with identical records in 8 tables (2026-11-30, approved by the owner)
- [x] `fullImport` run against the real API, on a local backend only (2026-11-30, approved by the owner)
- [x] Both full translations rehearsed locally: 13 chapters were rejected; after the three new rules in [ADR 0008](decisions/0008-ingestion-and-reader.md), all 2,378 were stored and verse counts matched `books.json` ([results](sources-and-limits.md))
- [x] A full local re-run changed no scripture records: 2,378 unchanged, no chapter writes, identical tables, no duplicate keys
- [x] A run stalled by killing the local backend finished with `fullImport:resume` (with the parser as it was before the new rules)
- [x] `fullImport:abandon` refuses a finished run (unit test; abandoning a running run is also tested only in the in-memory mock)
- [x] New parser rules committed, passed by CI and merged ([pull request 62](https://github.com/Cancey-Dejean/cross-app/pull/62); CI passed on `main` at `a4163d0`)
- [x] Approved translations imported into the cloud development deployment (2026-11-30, approved by the owner; [results](sources-and-limits.md))
- [x] A full re-run on the cloud development deployment changes no scripture records: 2,378 unchanged, no chapter writes, identical tables
- [x] Usage from the cloud function logs recorded
- [x] Dashboard database storage and I/O recorded, as totals for all of the team's projects (screenshot shared 2026-11-30; [figures](sources-and-limits.md)). Cross App's own share is unknown
- [ ] Owner has reviewed the [verses found in only one translation](sources-and-limits.md)

### P2.5 Chapter reader (#27)
- [x] Direct loads, refresh and browser history work with anchors (Chromium and WebKit builds in Playwright)
- [x] Browser tests pass with the new parser rules (72 of 72, local, 2026-11-30)
- [x] A heading inside a verse checked in a browser, with the cloud data (appearance, heading level, 375 px width)
- [x] Verse links and several chapters checked with the full cloud data ([results](sources-and-limits.md))
- [ ] Real Safari
- [ ] VoiceOver

## Phase 3: Embeddings

### P3.1 Provider interface and OpenAI adapter (#28)
- [x] `EmbeddingProvider` interface, allowlisted factory and OpenAI adapter over HTTPS ([ADR 0004](decisions/0004-embeddings.md))
- [x] Adapter request, response order, dimension checks, errors and retry flags tested against a fake `fetch`
- [x] Real requests with the owner's key (P3.4 trial, 2026-12-03): replies passed the adapter's checks on `model`, count and order, and reported tokens

### P3.2 Model registry and vector index (#29)
- [x] Only allowlisted model configurations can be registered, store vectors or be searched; the routing key comes from the allowlist
- [x] A model can be activated only when `ready`; the model it replaces is kept for rollback
- [x] Vectors from different models cannot mix in a search: every search names one model and filters on it, and results from another model are dropped when passages are read (tested; the test fails if the filter is removed)
- [x] A way to mark a model `ready`, gated on coverage (`embeddingCoverage:markReady`, P3.4; replaced by `embeddingMigration:validate` in P7.2)

### P3.3 Passage chunking (#30)
- [x] Same input gives same chunks and IDs: keys come from the translation's references, and the hash from the text alone ([ADR 0004](decisions/0004-embeddings.md))
- [x] A passage per verse, and passages of 3 to 8 verses that stay within a section and follow paragraph breaks (tested on every fixture; the Mark 7 passages are fixed in a test)
- [x] Importing a chapter rebuilds its passages in the same transaction; re-importing the same content writes nothing
- [ ] Passages built for the chapters already in the cloud with `passages:rebuild` (owner's approval: it adds storage, see the [capacity risk](sources-and-limits.md))

### P3.4 Resumable embedding jobs (#31)
- [x] Jobs embed one translation's passages in batches of up to 64, with a checkpoint after each, retries for busy or failing providers, and token counts ([ADR 0004](decisions/0004-embeddings.md))
- [x] Failed jobs resume from the last checkpoint without resending finished passages (tested against a fake provider)
- [x] Coverage counts current, out-of-date and missing vectors without reading the vectors; a model is marked `ready` only at full coverage (tested)
- [x] Owner's decision (2026-12-03): BSB only, both verse and context passages
- [ ] Storage plan: the estimate for that choice (about 450 MB) is above the free plan's remaining space (about 298 MB)
- [x] `OPENAI_API_KEY` set on the dev deployment (2026-12-03)
- [x] BSB passages built on the dev deployment with `passages:rebuild`: 36,519 passages from 1,189 chapters (2026-12-03)
- [x] Trial batch: 500 vectors, 24,927 tokens, job paused at its limit (2026-12-03)
- [ ] Storage measured with a small batch before the full run (`embeddingJobs:start` with `maxVectors`) ([capacity risk](sources-and-limits.md))
- [ ] Corpus coverage verified on the cloud data after the full run

## Phase 4: Search

### P4.1 Reference parser and query validation (#32)
- [x] A query that is only a reference resolves to canonical verses: book names, codes and common abbreviations, single verses, verse and chapter ranges, ranges across chapters, and one-chapter books such as `Jude 3` ([ADR 0009](decisions/0009-search.md))
- [x] Invalid references say why: numbers that start at 0, ranges that end before they start, a chapter or verse past the end, a verse no translation has, a passage over 200 verses (tested)
- [x] Queries of 2 to 200 characters; normalization changes only the form and keeps every word, negations included (tested)
- [ ] Book names and abbreviations reviewed by the owner

### P4.2 Keyword and vector retrieval (#33)
- [x] Keyword and vector candidates for one query, found concurrently: 40 per channel by default, at most 256 ([ADR 0009](decisions/0009-search.md))
- [x] Both channels filter by book or testament inside their index, not afterwards; filters that contradict each other find nothing (tested)
- [x] Vector candidates come only from the active model, read once per request, with the query embedded under the same preprocessing version
- [x] When the query cannot be embedded, or no model is active, keyword candidates still come back and the vector channel says why; the query is never logged (tested)
- [x] Passages and vectors stored before P4.2 backfilled on dev (`searchFilters:backfill`, 2026-12-03)
- [ ] Filter fields made required once every deployment with passages is backfilled

### P4.3 Rank fusion, deduplication and fallback (#34)
- [x] Keyword and vector candidates ranked together by reciprocal rank fusion, `weight / (60 + rank)`, equal weights to start; ties broken the same way every time ([ADR 0009](decisions/0009-search.md))
- [x] Overlapping passages, and the same verses in another translation, folded into the better-ranked one by canonical verse (tested)
- [x] At most 30 results per query, all returned at once; no stored copy of the query for paging
- [x] When embeddings fail or no model is active, results come from keyword search alone and say why (tested)
- [ ] Weights tuned on the evaluation set, once a hybrid baseline exists (P4.6)

### P4.4 Search landing and results (#35)
- [x] `/` and `/search` built from [the approved design](design/search.md): landing, input error, hybrid, keyword-only, exact reference, reference not found, no results, filtered to nothing, show more, loading, failed and rate-limited states ([ADR 0009](decisions/0009-search.md))
- [x] Results show exact passage text and how each was found; no generated answers and no scores
- [x] Filters, the open passage and the reading panel kept in the address; Back and forward work (browser tests)
- [x] Status line announces the count and mode; the results region is busy while searching; errors are alerts; axe finds no violations (browser tests)
- [x] Only `search:search` and `search:reference` are public (tested)
- [x] Compare on each result (P5.2)
- [ ] Cross-references on each result (Phase 6)
- [x] Search limited per visitor (P4.5)

### P4.5 Protect the search endpoint (#36)
- [x] Each search counted against the visitor's limit (10 at once, 20 a minute) and a shared one (600 a minute); past either, the page says how long to wait (tested, [ADR 0009](decisions/0009-search.md))
- [x] Query embeddings have a shared limit (300 a minute); past it, search goes on with keyword results and says so, and nothing is sent to OpenAI (tested)
- [x] A query embedding gets 5 seconds, then search goes on with keyword results (tested)
- [x] Raw queries over 2,000 characters refused before normalizing; visitor ids must be UUIDs (tested)
- [x] The OpenAI key is read only by Convex functions; no web app code names it (tested)
- [x] No query stored or logged; limit rows older than a day deleted daily (tested)
- [x] Limits by IP address (P8.2, [ADR 0015](decisions/0015-security-and-cost-controls.md))
- [ ] Budget alerts (owner, with P8.1); search counts in P8.3

### P4.6 Search evaluation baseline (#37)
- [x] Query set of 34 graded queries: references, keywords, questions, topics, ambiguous words and queries meant to find nothing, with every seed from plan section 12 ([search evaluation](search-evaluation.md))
- [x] Recall@10, MRR, nDCG@10, duplicate rate and p50/p95 latency, scored on the public search's path (tested)
- [ ] Query set reviewed by the owner
- [x] Keyword-only baseline recorded on the dev deployment (2026-12-04, owner's approval): Recall@10 0.530, MRR 0.611, nDCG@10 0.501, duplicates 0, p50 163 ms, p95 284 ms ([results](search-evaluation.md))
- [ ] Hybrid baseline, after the full embedding run (P3.4)
- [ ] Aliases (pork, swine, pig) and fusion weights decided from the hybrid baseline

## Phase 5: Comparison

### P5.1 Translation switcher (#38)
- [x] Switching translation keeps the canonical verse, through `verseMappings`, not the verse number ([ADR 0008](decisions/0008-ingestion-and-reader.md#translation-switch-phase-5-p51))
- [x] A verse the other translation lacks lands on its missing-verse note, and the verse bar says so before the switch ("not in the BSB")
- [x] Alternate numbering named in the verse bar ("Mark 7:15 in the BSB"); mapped, unmapped, alternate and cross-chapter cases tested with convex-test (alternate ones synthetic)
- [x] Back and forward, keyboard, 375 px, axe and console checks in the browser tests
- [ ] Verse bar numbering notes reviewed as design (new wording, no new layout)
- [ ] Real Safari and VoiceOver

### P5.2 Parallel comparison (#39)
- [x] `/compare/[book]/[chapter]` from [the approved design](design/reader-compare.md#comparison): one row per canonical verse, columns with pinned names from 1024px, labeled stacks below ([ADR 0008](decisions/0008-ingestion-and-reader.md#comparison-phase-5-p52))
- [x] Cells lined up through `verseMappings`: missing, missing runs, other numbering, combined and cross-chapter cases tested with convex-test (the last three synthetic)
- [x] Range and translations in the address; at least one translation stays chosen; an invalid range shows a message and the whole chapter (tested)
- [x] Each shown translation credited with the approved wording and retrieval date
- [x] Compare from the reader's pinned bar, its selected-verse bar and each search result
- [x] Back and forward, keyboard, 375 px, axe and console checks in the browser tests
- [ ] New wording for verses numbered differently or combined reviewed as design
- [ ] Whether search results keep Open chapter beside Compare (owner)
- [ ] Real Safari and VoiceOver

### P5.3 Surrounding context and result links (#40)
- [x] Context view: the reading pane (from 1024px) and bottom panel show the result's whole chapter with only its verses marked, scrolled to the first one (built in P4.4, [the approved design](design/search.md))
- [x] Each search result has Read in context and Compare (Compare from P5.2), and Open chapter until the owner decides on it
- [x] Search, context and compare flow end to end in `tests/e2e/flow.spec.ts`: search, Read in context, Compare, Open chapter, then Back to the same question and open result; a verse the BSB lacks explained from search to comparison; the same path by keyboard (Chromium, 375 px and WebKit)
- [ ] Real Safari and VoiceOver

## Phase 6: Relationships

### P6.1 Import cross-references (#41)
- [x] Importer for the approved dataset (`open-cross-ref`): checked against the allowlist, the reviewed license address and the API's change notice before anything is written ([ADR 0010](decisions/0010-cross-references.md))
- [x] Each edge keeps the dataset's direction, its raw score and its place in the dataset's list, and points at its chapter's import record: source address, retrieval date and dataset version (tested)
- [x] References resolve only to existing canonical verses, by key; the importer creates no verse (tested)
- [x] Unreadable, cross-chapter, repeated and unresolved references are quarantined with the reason and the reference as given, and listed by `reports:quarantinedCrossReferences` (tested)
- [x] A second import changes nothing; a chapter is rewritten when its content changes or a reference newly resolves, and dropped references are removed (tested)
- [x] Resumable run with bounded requests, retries, checkpoints and a failure log (tested against a fake source)
- [x] Fixture: three real chapters (Leviticus 11, Deuteronomy 14, Mark 7), unchanged from the API (checked against it on 2026-12-04)
- [ ] Owner's decision on cross-chapter ranges: the API hides 96 of 655, so some may be stored with the wrong end; OpenBible.info's own file gives them in full ([ADR 0010](decisions/0010-cross-references.md#quarantine-reasons))
- [ ] Storage plan before a full import: edges alone are estimated at about 120 MB as JSON, possibly about 280 MB with indexes ([cost](decisions/0010-cross-references.md#cost))
- [ ] Full import on the dev deployment, after scripture (owner's approval)
- [x] Credit wording approved, before P6.2 shows any link (2026-12-04, [ADR 0005](decisions/0005-source-allowlist.md#credit-wording))

### P6.2 Related passages (#42)
- [x] Owner's decisions (2026-12-04): credit wording approved; the dataset's own order (`rank`), never the score; a list under each search result and a separate search group ([ADR 0011](decisions/0011-related-passages.md))
- [x] Each search result's **Cross-references** list, loaded when opened: 5, then up to 10, with the total, the reference, translation and exact text, linked to the reader (tested)
- [x] Search's one-hop expansion: the first 3 results, at most 2 references each, 6 in all, under **Linked by cross-reference**, each naming the result that lists it; inside the search's filters; none for an exact reference (tested)
- [x] Fan-out bounded and deduplicated: no target shares a verse with the passage, a result or a target kept before it; passages over 10 verses are not expanded (tested)
- [x] Credit and retrieval date wherever a link is shown; with no approved wording, nothing is listed and the button is not drawn (tested)
- [x] Keyboard, 375 px, axe and console checks in `tests/e2e/related.spec.ts`; the browser tests' backend now loads the cross-reference fixtures after scripture, twice, and checks the second load changes nothing
- [ ] New wording and layout (the button, the list and the search group) reviewed as design
- [ ] Shown on the dev deployment, after the full cross-reference import (P6.1)
- [ ] Real Safari and VoiceOver

### P6.3 Graph explorer (#43)
- [x] `/explore/[verseKey]` from [the approved design](design/graph.md), with React Flow: graph from 1024px, list below, view in the address ([ADR 0012](decisions/0012-graph-explorer.md))
- [x] Bounded: 12 at first, 6 more at a time up to 36, one hop of up to 4 from at most 8 references, 69 nodes at most; deduplicated and in the dataset's order, never by score (tested)
- [x] Published and computed links drawn apart (solid and labeled "Published"; dashed and labeled "computed similarity"), stated in a legend; no computed similarity exists, so none is shown (tested)
- [x] Each link's direction and source, the chosen passage's exact text, and the credit with retrieval dates; nothing without approved wording (tested)
- [x] Reached from each search result's cross-reference list and from the reader's selected-verse bar
- [x] Keyboard, 375 px, axe and console checks in `tests/e2e/explore.spec.ts`
- [ ] Owner's decisions: computed similarity, the entry points, and whether the graph's size belongs in the address ([ADR 0012](decisions/0012-graph-explorer.md#open-questions-owner))
- [ ] New wording (entry links, expansion messages, legend note, empty state) reviewed as design
- [ ] Shown on the dev deployment, after the full cross-reference import (P6.1)
- [ ] Real Safari and VoiceOver

### P6.4 Graph accessibility (#44)
- [x] The graph is one Tab stop; arrow keys, Home and End move between nodes in the list's order; Enter or Space shows one (tested) ([ADR 0012](decisions/0012-graph-explorer.md#keyboard-and-screen-readers-p64))
- [x] A node focused off the canvas or under the zoom buttons is brought into view (tested)
- [x] Focus moves on when "Show more", "Show its references" or "Reset" goes away, in the graph and the list (tested)
- [x] Zoom buttons keep focus at the zoom limits, marked `aria-disabled` (tested)
- [x] React Flow's descriptions of moving and deleting nodes removed; the keys are described on the canvas and on screen
- [x] Keyboard-only workflow in `tests/e2e/explore.spec.ts`, in Chromium, at 375 px and in WebKit
- [x] Owner's decision on phones: the list stays the default; no phone layout for the graph (2026-12-04, [ADR 0012](decisions/0012-graph-explorer.md#phones))
- [ ] The keyboard line under the graph reviewed as design
- [ ] Real Safari and VoiceOver

## Phase 7: Migration

### P7.1 Register a target model and backfill (#45)
- [x] Owner's choice of target (2026-12-04): `text-embedding-3-large` at 1,536 dimensions, allowlisted beside the first model and sharing its table and index; no schema change ([ADR 0013](decisions/0013-embedding-migration.md))
- [x] `embeddingMigration:startBackfill` registers the target as `building` and starts a resumable job over everything search reads (BSB, verse and context); it refuses the active model, a retired model and one not allowlisted (tested)
- [x] Search stays on the active model during a backfill: the same ranked results before, during and after it, within a book or testament, through the public search, and when the target's requests fail; the test fails without the model filter (tested)
- [x] `embeddingMigration:status`: the target's jobs, its coverage of search's corpus, and whether search uses it (tested)
- [ ] Trial batch of the target on the dev deployment (`maxVectors`), to confirm the reply names `text-embedding-3-large` and to measure storage (owner's approval: about US$0.24 for the whole corpus, and a second set of vectors)
- [ ] Storage plan for two sets of vectors, after the first model's ([capacity risk](sources-and-limits.md))
- [ ] Full backfill on the dev deployment while the first model serves search (owner's approval; needs the first model active)

### P7.2 Validate coverage and quality (#46)
- [x] Owner's tolerances (2026-12-04): Recall@10, MRR and nDCG@10 each at most 0.02 below what search serves now, the duplicate rate at most 0.02 above, p95 latency at most 1.5 times an active model's ([ADR 0013](decisions/0013-embedding-migration.md#validation-p72))
- [x] `embeddingMigration:validate` marks a model `ready` only when every gate passes: complete coverage of everything search reads, no query embedding errors, every reference query resolved first, and quality, duplicates and latency within the tolerances (tested; the tests fail when the quality gate always passes, or when evaluation ignores the pinned model)
- [x] The target is compared with what search serves now, query by query: the active model, or keyword search alone before one is active (latency then reported, not gated)
- [x] Coverage is checked first: the set is not run, and nothing is sent to OpenAI, on an incomplete model (tested)
- [x] Catch-up: a passage changed since the backfill blocks `ready` until `startBackfill` runs again and embeds only what changed (tested)
- [x] Reports keep the query set's status: gates may pass on the draft set (owner's choice, 2026-12-04), and the report says so
- [x] Cost: the backfill's tokens and each side's query tokens are in the report
- [x] `embeddingCoverage:markReady` removed, so no path marks a model `ready` without the gates
- [ ] Validation of the target on the dev deployment (`scripts/validate-model.mjs`; owner's approval: about 60 OpenAI requests, and it needs the full backfill)
- [ ] Owner's review of the query set before the tolerances guard a production switch

### P7.3 Activation, rollback and cleanup (#47)
- [x] `embeddingCutover:activate` checks the model's coverage again, then switches search to it in one transaction and keeps the replaced model as the rollback target; it refuses a model that is not `ready`, already active, or has a job running, and the switch refuses if search changed models meanwhile (tested; the tests fail without the coverage check)
- [x] `embeddingAdmin:activateModel` replaced by `embeddingCutover:switchModel`, the step `activate` and `rollback` make after their checks
- [x] Each request keeps the model it started with; there is no query cache to invalidate ([ADR 0013](decisions/0013-embedding-migration.md#activation-rollback-and-cleanup-p73))
- [x] `embeddingCutover:rollback` restores the replaced model and can itself be undone; it refuses an incomplete model unless `allowIncomplete` is passed (owner's choice, 2026-12-04) (tested)
- [x] Cleanup in two deliberate steps (owner's choice, 2026-12-04): `retire`, which refuses the active model and the rollback target unless `endRollback` is passed, then `cleanup`, which deletes a retired model's vectors in batches and leaves other models' alone (tested)
- [x] `by_model` indexes on `embeddings_1536` and `embeddingRecords`, for the cleanup
- [ ] Cutover and rollback on the dev deployment (owner's approval; needs the target validated)
- [ ] Cleanup of the old model on the dev deployment, once rollback is no longer needed (owner's approval; cannot be undone)

### P7.4 Embeddings dashboard (#48)
- [x] Owner's choices (2026-12-05): Clerk with an allowlist of administrators, read-only first, built on the foundation with shadcn's `sidebar-02` ([ADR 0014](decisions/0014-admin-access.md))
- [x] Convex checks every admin call: `ADMIN_USER_IDS` on the deployment holds the Clerk user IDs allowed in; signed-out and other users get no data (tested)
- [x] `/admin/embeddings`: failed jobs, the model serving search, the rollback target, last successful indexing, the models and jobs tables, and a coverage check per model that sends nothing to OpenAI
- [x] Clerk loads under `/admin` only, never in keyless mode; without keys the page says sign-in is not set up
- [x] Sign-in and sign-up at `/admin/sign-in` and `/admin/sign-up`, inside `Suspense`; `clerk init`'s site-wide `ClerkProvider` and root `/sign-in` and `/sign-up` undone (owner's choice, 2026-12-05)
- [x] `/designs/admin`: the dashboard with sample data, in development
- [x] Clerk application "Cross Ref" linked and its development keys pulled into `.env.local` (2026-12-05)
- [x] Convex issuer (`CLERK_JWT_ISSUER_DOMAIN`) and allowlist (`ADMIN_USER_IDS`, the owner's account) on the dev deployment, and the functions pushed (owner's approval, 2026-12-05)
- [x] The dashboard checked signed in on the dev deployment (2026-12-05): real models and jobs; the coverage check gave 500 of 36,519 passages current for `text-embedding-3-small`, in about 37 seconds, with only "Checking…" meanwhile
- [ ] Production: a Clerk production instance, its keys on the host, and the production deployment's issuer and allowlist (Phase 8)
- [x] Dashboard actions: done in P7.5

### P7.5 Dashboard actions (#48)
- [x] Owner's choice (2026-12-05): add the actions, each behind a confirmation ([ADR 0014](decisions/0014-admin-access.md#actions-p75))
- [x] `adminEmbeddingActions`: start a backfill, pause and resume a job, validate, activate, roll back, retire and clean up; each checks for an administrator, then calls the internal step the command line uses, with its checks (tested; the refusal test fails without the check)
- [x] A step's refusal reaches the page with its reason (`{ code: "failed", message }`), not the deployment's hidden "Server Error" (tested)
- [x] Validation runs on the committed query set, bundled with the functions; the page cannot send another (tested)
- [x] Confirmations: optional limit on vectors for a backfill or resume; requests counted before a validation; `allowIncomplete` for a rollback; `endRollback` for retiring the rollback target; the model's name typed before deleting vectors
- [x] `/designs/admin` shows the buttons and opens the confirmations
- [x] Functions pushed to the dev deployment (owner's approval, 2026-12-05): all eight listed as public by `convex function-spec`
- [ ] One action tried there signed in, by the owner
- [ ] Second factor on the administrator's Clerk account
- [ ] Buttons and confirmations reviewed as design

## Phase 8: Production

### P8.1 Deploy to Vercel and Convex (#49)
- [x] Owner's choices (2026-12-05): deploy, then import only if storage allows; admin off in production; production builds only; the OpenAI key removed from production until a production key exists
- [x] Vercel project `cross-app` linked to the GitHub repository; production <https://cross-app-tawny.vercel.app>, first deployed from `main` (`f4bce1c`) on 2026-12-05
- [x] `vercel.json`: build command `npx convex deploy --cmd 'pnpm build'` and `main` only; the project's Ignored Build Step also skips every other branch; no previews, so no preview needs a Convex key
- [x] Separate production credentials: a production deploy key (`vercel-production`) and a new gateway secret, each piped from one command to the next, never shown; Vercel holds them as sensitive, Production only. The development key and secret are unchanged
- [x] `OPENAI_API_KEY` removed from Convex production; no Clerk keys in production, so `/admin` says sign-in is not set up
- [x] The build uses pnpm 12.23.0 through Corepack (`ENABLE_EXPERIMENTAL_COREPACK=1`) and Node 24
- [x] Checked on production: the home page, the admin page (sign-in not set up), unknown addresses (404), and search reaching Convex with the right secret. With no scripture, search says "Search didn’t finish" (Convex: no recorded approval for BSB) and reader pages say not found
- [x] Found: the runbook expected search to answer on an empty deployment; it refuses until a translation is approved and imported. Runbook corrected
- [x] Production search settings created (`embeddingAdmin:ensureSearchConfig`)
- [x] Storage measured before importing: development holds 101 MB of documents, about 280 MB counted with indexes; production's scripture would add about 225 MB, about all of the Free plan's 0.5 GB. Not imported
- [ ] Owner: free space or change plan, then approve and import BSB and WEB on production (runbook step 6)
- [ ] Owner: a production OpenAI project, key and budget; Clerk production with a domain the owner holds (runbook steps 5 and 9)
- [x] A push to a branch other than `main` seen to build nothing on Vercel: `phase-8/deploy` (`82810ef`) was pushed 2026-12-06 at 04:54 UTC, after the first production deployment at 04:37, and Vercel made no deployment for it; its only deployments are the four from `main` (checked 2026-12-09)

### P8.2 Security and cost controls (#50)
- [x] Search goes through `/api/search`, which adds a keyed hash of the caller's IP address; Convex's search answers only with the gateway secret, so it cannot be called around the limit ([ADR 0015](decisions/0015-security-and-cost-controls.md)) (tested; the tests fail without the check)
- [x] Each IP address: 30 searches at once, then 60 a minute, beside the visitor and shared limits; the address is read only on Vercel and never reaches Convex (tested)
- [x] `/api/search` accepts at most 16 KB, rebuilds the request so a browser cannot add a secret or address, waits 15 seconds for Convex and logs nothing of the query (tested)
- [x] Timeouts, size limits and concurrency caps reviewed; the most the limits can cost in query embeddings estimated ([ADR 0015](decisions/0015-security-and-cost-controls.md#what-the-limits-cost-at-most))
- [x] Secrets reviewed: each read only where it is needed (tested); no keys found in any branch's history; `SEARCH_GATEWAY_SECRET` added to `.env.example`
- [x] `pnpm test:e2e` gives its throwaway backend and the app a fresh gateway secret; the browser tests search through the route
- [x] `SEARCH_GATEWAY_SECRET` set in `.env.local` and on the dev deployment (found set during P8.1, 2026-12-05)
- [ ] Budget alerts in the OpenAI, Convex and Vercel dashboards, with separate production keys (owner, with P8.1)

### P8.3 Monitoring and backups (#51)
- [x] Search counts by UTC hour: searches, references, hybrid, keyword-only by reason, empty, refused queries, failures, query tokens and latency buckets; no query, visitor, address or result stored or logged (tested; [ADR 0015](decisions/0015-security-and-cost-controls.md#monitoring-p83))
- [x] Refusals by the limits or the gateway write nothing; evaluation is not counted; a failed write never fails the search (tested)
- [x] `searchMetrics:summary` gives totals and day by day, with p50 and p95 upper bounds, for up to 31 days (tested)
- [x] Counts kept 90 days, then deleted daily (tested)
- [x] Backup and restore written up: `convex export`, `convex import --replace-all`, and what can be rebuilt from sources instead ([ADR 0015](decisions/0015-security-and-cost-controls.md#backups-and-recovery-p83))
- [x] Recovery tested: `pnpm test:recovery` (also in CI) exports a local backend, empties two tables, restores it and finds every row as it was
- [ ] A restore tested on a cloud deployment the owner can overwrite (with P8.1)
- [ ] Periodic backups on production (owner: they need the Convex Pro plan; otherwise exports on a schedule the owner keeps)
- [ ] A dashboard card and alerts for the search counts (with production)

### P8.4 End-to-end and accessibility pass (#52)
- [x] A pass over every kind of page at 1280 and 320 pixels: title, language, landmarks, top heading, axe, sideways scrolling; and what each page does when the search route, the provider, a Convex query or Convex's live connection fails
- [x] Found and fixed: focus fell to the page after "Try again" (a failed search, and the keyword-only note); it now goes to the question, above the status line (tested; focus was on `body` before)
- [x] Found and fixed: unknown addresses and `notFound()` showed Next.js's own page, with no main landmark, a "404: …" title and two axe violations. `src/app/not-found.tsx` has the app's header, "Page not found" and a link to search (tested)
- [x] Found and fixed: a failed Convex query showed Next.js's bare "This page couldn't load". `src/app/error.tsx` says the page didn't load, moves focus to its heading, and tries again (tested: it recovers)
- [x] Found and fixed: the admin page without sign-in had no top heading
- [x] Fixed (2026-12-09): reader, compare and explore addresses that cannot exist answered 200 (checked on production: `/bible/xyz/genesis/1`, `/bible/bsb/genesis/999`, `/compare/notabook/1`, `/explore/zzz`). `src/proxy.ts` now answers them 404 with the app's not-found page, before the page streams, by checking the translation against the allowlist and the book, chapter and verse against the canon; nothing is fetched (`src/lib/known-address.ts`). A chapter of the canon that is not stored still shows the not-found page with 200 and `noindex` (tested: the browser tests check each status)
- [x] `tests/e2e/resilience.spec.ts`: the search route failing in five ways (Convex, time limit, not set up, not JSON, unreachable), each with the question kept and no axe violations; trying again from the keyboard; the keyword-only note while the provider is down and gone once it is back; a failed query and its recovery; results while Convex's websocket is down
- [x] `tests/e2e/accessibility.spec.ts`: every kind of page has its own title, `lang`, one main landmark and one `h1`; fits 320 pixels (WCAG 1.4.10); the not-found page; the admin pages without sign-in
- [x] The browser tests blank Clerk's keys, so a local run matches CI instead of reading `.env.local`
- [x] Keyboard, 375-pixel and WebKit coverage of the reader, search, compare, related passages and graph was already in their specs; all three projects run the new specs too
- [ ] VoiceOver with real Safari, by the owner (automated checks cover names, roles and landmarks, not what is announced)
- [ ] The new not-found and error pages reviewed as design (new wording)

### P8.5 Documentation and runbook (#53)
- [x] [Runbook](runbook.md): what runs where, every setting and secret and where it is set, first production setup in order, deploying and undoing a deployment, routine checks, what to do when search fails, falls back, is limited or a secret leaks, imports, embeddings, backups and restoring, administrators
- [x] Found while writing it: a new deployment has no search settings, and `embeddingCutover:activate` refuses until `embeddingAdmin:ensureSearchConfig` runs; now step 8 of the production setup
- [x] Found: rolling back on Vercel does not roll back Convex's functions or schema; the runbook says how to undo a Convex change
- [x] [Privacy](privacy.md): what visitors and administrators send, to whom, and for how long, with where the code enforces it
- [x] [Licensing](licensing.md): what each source allows and requires, where the credits appear, and what is still open
- [x] README brought up to date (it still described Phase 2), with setup including the gateway secret; `.env.example`'s OpenAI note corrected
- [x] The runbook's Convex commands checked against `convex-test` with their documented arguments; every link and anchor in the new documents checked
- [x] The production steps run so far (1 to 4 and 8) and corrected in P8.1; the rest wait for the owner
- [ ] Owner: whether to publish a privacy notice, and a license for the app's own code (the repository is public without one)

## Later phases

- [ ] **6 Relationships:** cross-reference import, related passages, graph
- [x] **7 Migration:** optional protected `/admin/embeddings` dashboard (read-only in P7.4, actions in P7.5)
- [ ] **8 Production:** deployed without scripture (P8.1, import waits for storage); rate limits and security controls in P8.2, monitoring and backups in P8.3, the end-to-end pass in P8.4, privacy and licensing documents and the runbook in P8.5
- [ ] **9 Optional:** accounts, highlights, notes, bookmarks, reading plans

## Unresolved issues

| Issue | Needed by |
|---|---|
| KJV samples remain public in Git history (no longer on `main` since the Phase 1 merge; `design/phase-0` deleted on 2026-12-03) | Owner's decision |
| KJV UK rights unverified; the KJV stays disabled | Before the KJV is ever enabled |
| Which countries the app serves (affects KJV) | Before the KJV is ever enabled |
| Whether Vercel keeps the search question in `?q=` anywhere: its runtime logs show `/search` without the query (checked 2026-12-05 with `vercel logs --json`); other Vercel records not checked ([privacy](privacy.md#open)) | Owner's privacy notice |
| The app's own code has no license, though the repository is public | Owner's decision |
| How to use the cross-reference `score`: it appears to be an older snapshot of OpenBible.info's votes (-85 to 1,321 in its file); stored as given, never shown, not used to rank or filter. P6.2 keeps the dataset's order (`rank`) instead | Before anything orders or filters by it |
| The cross-reference list, its button and the "Linked by cross-reference" group are new wording and layout that the approved design does not show; the credit's "between [date] and [date]" form is not part of the approved wording | Next UI review |
| Cross-chapter cross-reference ranges: the API keeps only the end verse. It shows 559 of 655 as ending before they start (quarantined); 96 look like ordinary ranges, and some would be stored with the wrong end (Leviticus 1:1–5:6 as 1:1–6). OpenBible.info's own file gives all of them in full ([ADR 0010](decisions/0010-cross-references.md#quarantine-reasons)) | Owner's decision: API or OpenBible.info's file, before a full import |
| Cross-references may need about 280 MB with indexes (estimate), about all of the Free plan's remaining space | Before a full cross-reference import |
| Production's scripture (about 225 MB with indexes) and development's data (about 280 MB) together reach the Free plan's 0.5 GB (measured 2026-12-05) | Before importing on production |
| No combined verse or alternate canon seen in either full translation; the owner's review of the unmatched-verse report is pending | Before #26 is closed |
| Four numbers that are footnote-only in WEB have no text in either translation: the reader skips them, and a link to one says the chapter has no such verse | Undecided |
| The approved design does not cover a heading inside a verse; it is drawn like a section heading | Next UI review |
| The verse bar's numbering notes ("not in the BSB", "Mark 7:15 in the BSB") are new wording that the approved design does not show | Next UI review |
| Footnotes are stored but not shown (not designed) | Undecided |
| Reader database reads may use up the free monthly allowance | Phase 8 |
| Scripture is estimated at 165–300 MB of the free 0.5 GB, before any embeddings | Phase 3 |
| The team's database I/O was 22.29 GB for 2026-11-01 to 2026-12-01, far over the Free plan's 1 GB a month; which projects used it is unknown. Going over may make writes or function calls fail | Before the plan changes (reset on 2026-12-01) |
| The team's database storage was 201.97 MB, leaving about 298 MB of the Free plan's 0.5 GB, less than the 382 MB estimate for BSB verse vectors | Phase 3, before any vectors |
| The WEB's note for Romans 16:25–27 describes verse numbers only; a WEB footnote says some texts number Romans 14:24–26 that way. No mapping links them | Review of the verse list |
| Real Safari not tested (not done in Phase 1) | Each UI phase |
| Screen readers not tested (VoiceOver) | Each UI phase and Phase 8 |
| With Convex's live connection down, the reading pane and cross-reference lists show their placeholders until it reconnects, with nothing said; search results still come | Undecided |
| The not-found page ("Page not found") and the error page ("This page didn’t load") are new wording and layout that the approved design does not show | Next UI review |
| With Clerk's development keys, axe finds a colour-contrast problem inside Clerk's sign-in form (`.cl-internal-*`); which element was not checked. The browser tests run without Clerk keys | Before production sign-in (P8.1) |
| Search panel focus on the first Tab cycle | Phase 4 |
| Accounts, study tools and dark mode not designed. The embeddings dashboard and its actions were built on the foundation, `sidebar-02` and `alert-dialog` without a reviewed design (`/designs/admin`) | With their phases, or later; the dashboard at the next UI review |
| The comparison's wording for verses numbered differently ("Romans 16:25 in the BSB") or combined ("part of verse 15") is new and unreviewed; real data has neither case yet | Next UI review |
