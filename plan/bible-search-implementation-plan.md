# Semantic Bible Search — Implementation Plan

## 1. Instructions for the implementing agent

Build a scripture-first Bible research application that lets users ask natural-language questions, discover relevant passages, compare translations, and navigate a network of biblical cross-references. Implement the project incrementally, with working tests and documentation at every milestone. Inspect the existing repository before making changes; preserve existing conventions and avoid unrelated rewrites. If starting from an empty repository, use the stack below. Verify current official API documentation, package compatibility, translation licenses, and hosting limits before implementation. Do not invent scripture, cross-references, API responses, or search scores. Record architectural decisions and unresolved issues in the repository.

## 2. Product goals

- Search by natural-language questions, keywords, topics, or explicit scripture references.
- Return authentic Bible passages, ranked by relevance, with surrounding context.
- Compare available translations for the same canonical passage.
- Provide stable, shareable verse anchor links.
- Explore published cross-references and clearly labeled semantic relationships.
- Start with OpenAI embeddings while keeping the embedding provider replaceable.
- Keep scripture, user data, and relationships independent of generated vectors.
- Deliver an accessible, responsive, scripture-first experience rather than an AI chatbot.

Example query: `What does the Bible say about eating pork?` Relevant candidates may include Leviticus 11:7–8, Deuteronomy 14:8, Mark 7:18–23, Acts 10:9–16, and Romans 14. These are examples for evaluation, not assertions that every passage has the same theological meaning or that they are direct cross-references in the imported dataset.

### Non-goals for MVP

No generated theological answers, personalized doctrinal recommendations, audio streaming, social features, or automatic generation of authoritative cross-references. Authentication and personal notebooks can follow the public search MVP. Do not treat semantic similarity as proof of theological equivalence.

## 3. Technology stack

| Layer | Technology |
|---|---|
| Web | Next.js App Router, TypeScript, React 19-compatible release |
| UI | Tailwind CSS v4, shadcn/ui, accessible native HTML |
| Database and backend | Convex |
| Scripture source | Free Use Bible API |
| Embeddings | OpenAI `text-embedding-3-small`, initially 1536 dimensions |
| Future embedding providers | Ollama/self-hosted models via adapters |
| Search | Convex full-text search and vector search, application-level rank fusion |
| Graph | React Flow (`@xyflow/react`) |
| Deployment | Vercel and Convex |
| Testing | Vitest, Playwright, automated accessibility checks |

Use server-side provider credentials. Do not require a generative LLM for query interpretation or ranking. Use compatible pinned dependency versions and a lockfile. Sanity and Clerk are optional future integrations, not MVP dependencies.

## 4. System architecture

```mermaid
flowchart TD
  U[Search UI] --> S[Search orchestration action]
  S --> E[Embedding provider interface]
  E --> O[OpenAI adapter]
  E -. future .-> L[Ollama adapter]
  S --> K[Full-text index]
  E --> V[Versioned vector index]
  K --> R[Rank fusion and deduplication]
  V --> R
  R --> C[Canonical scripture and cross-references]
  C --> U
  B[Free Use Bible API] --> I[Validated ingestion pipeline]
  I --> C
  I --> J[Resumable embedding jobs]
  J --> E
  J --> V
```

Source content is the authoritative data layer. Search indexes and embeddings are derived, replaceable artifacts. Keep external API calls in Convex actions or server-only services, with database reads/writes performed through Convex queries and mutations as appropriate. Convex vector search belongs in actions; confirm current APIs before coding. Do not expose secrets to the browser.

## 5. Data ingestion and licensing

Reference documentation: https://bible.helloao.org/docs/

Candidate endpoints (verify against current documentation):

- `GET https://bible.helloao.org/api/available_translations.json`
- `GET https://bible.helloao.org/api/BSB/JHN/3.json`
- `GET https://bible.helloao.org/api/d/open-cross-ref/LEV/11.json`

Start with BSB, KJV and WEB where the intended deployment's license permits. KJV rights can differ by jurisdiction. Verify each translation's license, attribution requirements, redistribution rights, offline storage rights and whether embedding generation is permitted. Verify cross-reference dataset licensing separately. API accessibility does not establish redistribution rights. Maintain a license allowlist; do not ingest unapproved sources.

Ingestion workflow:

1. Fetch translation metadata and verify license approvals.
2. Fetch book lists and chapter content; validate source payloads with runtime schemas.
3. Parse verse content while preserving textual structure and separating headings, notes and footnotes from verse text.
4. Map source references to canonical identifiers. Support translation-specific numbering, missing verses, combined verses and alternate canons through explicit mappings; never assume verse numbers always align.
5. Store original source identifiers, attribution, provenance, retrieval date, and content hashes.
6. Import cross-references, preserving original direction, source, and any supplied score. Quarantine unresolved references rather than fabricating mappings.
7. Build passage chunks from coherent paragraph boundaries when available, or bounded overlapping verse windows within a chapter.
8. Generate embeddings asynchronously and persist coverage statistics.

Use bounded concurrency, retry with exponential backoff and jitter, idempotent upserts, durable checkpoints, and failure logs. Re-running ingestion must not duplicate records. Keep source snapshots or manifests where licensing permits. Never fetch the entire Bible on every search.

## 6. Convex data model

Use Convex document IDs for internal relationships and stable human-readable keys for external references. Enforce logical uniqueness through transactional upserts and indexed lookups (do not assume indexes are unique constraints).

| Table | Main fields and indexes |
|---|---|
| `books` | canonical key, slug, title, testament, order, canon; index by slug/key |
| `chapters` | bookId, chapter number; index by book and number |
| `verses` | canonical key e.g. `LEV.11.7`, bookId, chapterId, verse label, canonical order; index by key and chapter/order |
| `translations` | code, name, language, license, attribution, source URL, enabled flag, rights review metadata; index by code |
| `verseTexts` | translationId, source reference, text, structured segments, contentHash, provenance; index by translation/source reference |
| `verseMappings` | verseId, verseTextId, mapping type, ordering; indexes in both directions |
| `passages` | stable key, translationId, start/end canonical references, ordered verse IDs, normalized search text, contentHash, chunking version; full-text search index with translation filter |
| `crossReferences` | source verseId, target verse/range, source dataset, optional raw score, relation type; indexes by source and target |
| `embeddingModels` | provider, model, dimensions, model revision, preprocessing version, status, index/table routing key |
| `embeddings_1536` | passageId, modelConfigId, contentHash, vector; vector index dimensions 1536 filtered by modelConfigId; regular index by passage/model |
| `embeddingJobs` | modelConfigId, status, cursor, totals, processed, failed, attempts, timestamps, error summary |
| `searchConfig` | singleton key, active modelConfigId, previous modelConfigId, ranking config version |
| `topics` (optional) | curated slug, title, description, provenance |
| `topicVerses` (optional) | topicId, verseId, curator/source, rationale |

Future `bookmarks`, `highlights`, `notes` and `readingPlans` should reference canonical verses, not embedding records. Scope all personal data to authenticated user IDs.

### Index design

Use a separate embedding table for each supported dimensionality (e.g. 768, 1024, 1536), or an equivalent schema with separate compatible vector fields/indexes. Each index has fixed dimensions; changing dimensions may require a schema deployment. Never mix different models in one unfiltered nearest-neighbor search, even when dimensions match. Validate vector length and finite values before persistence. Confirm Convex dimensional limits before adding models such as `text-embedding-3-large`; request a supported reduced dimension if necessary.

## 7. Provider-agnostic embedding architecture

```ts
export interface EmbeddingProvider {
  readonly provider: string;
  readonly model: string;
  readonly dimensions: number;
  embedQuery(text: string): Promise<number[]>;
  embedDocuments(texts: string[]): Promise<number[][]>;
}
```

```text
convex/
  schema.ts
  search.ts
  scriptures.ts
  ingestion.ts
  embeddingJobs.ts
  embeddingAdmin.ts
  lib/
    embeddings/
      types.ts
      factory.ts
      providers/
        openai.ts
        ollama.ts       # future adapter
    search/
      referenceParser.ts
      normalize.ts
      rankFusion.ts
      deduplicate.ts
      expandReferences.ts
```

The factory resolves a trusted, allowlisted model configuration. The OpenAI adapter uses the official SDK or HTTPS API; the Ollama adapter can use `/api/embed` with model-specific query/document formatting. The search service does not import provider SDKs directly. Store provider, exact model, dimensions, preprocessing and chunking versions, and content hash on generated data. Treat changes to any of these as potential reindex events.

Suggested server-only environment variables:

```dotenv
OPENAI_API_KEY=
# Future, protected endpoint only:
OLLAMA_BASE_URL=
OLLAMA_SERVICE_TOKEN=
```

Active model selection should live in the database so an administrator can switch a validated deployment atomically. Environment variables configure credentials, not index identity. Never log secrets or raw private queries by default.

### Indexing strategy

Start by indexing BSB as a modern English retrieval corpus; optionally index KJV as a second corpus if evaluation shows improved coverage. Display other licensed translations through canonical mappings without needing to embed every translation. Include verse-level units and short contextual passages (e.g. 3–8 verses) where appropriate; use deterministic chunk IDs and retain precise verse boundaries. Benchmark chunk sizes and overlap. Do not concatenate unrelated verses. Batch requests within provider limits, record token usage, use bounded job batches, and resume from durable checkpoints.

## 8. Hybrid search pipeline

1. Validate query length, language support, and filters. Detect an explicit reference such as `John 3:16` and resolve it deterministically before semantic search.
2. Normalize text conservatively; retain meaningful words and negations. Use a small curated alias list for terms such as pork/swine/pig where evaluation supports it.
3. Read the active model configuration once per request. Generate a query vector with the same model and preprocessing contract as the active corpus.
4. Run full-text retrieval and vector retrieval concurrently. Start with a configurable 30–50 candidates per channel, subject to backend limits.
5. Combine ranked results using reciprocal rank fusion (RRF), rather than adding incomparable raw text/vector scores. Starting formula: `score = sum(weight / (60 + rank))`; tune weights on a labeled evaluation dataset.
6. Deduplicate overlapping passages and translation duplicates using canonical references. Preserve strongest matching spans, and include diverse relevant contexts rather than returning a page of near-identical results.
7. Optionally expand the best seed results by one hop of published cross-references. Apply bounded fan-out, deduplicate, and label these separately or score them conservatively. Do not mistake all graph neighbors for direct answers.
8. Hydrate ranked results with exact verse text, translation metadata, attribution, context, and anchor links. Return no synthesized scripture.
9. Provide pagination or bounded continuation; use a short-lived cached ranked result set if stable paging is required. Avoid exposing raw vectors to clients.
10. If embeddings fail, degrade to keyword/reference search and report degraded search mode rather than claiming semantic results.

Example response contract:

```ts
interface SearchResponse {
  query: string;
  mode: 'hybrid' | 'keyword' | 'reference';
  results: Array<{
    passageId: string;
    canonicalStart: string;
    canonicalEnd: string;
    reference: string;
    translation: string;
    text: string;
    href: string;
    matchType: 'semantic' | 'keyword' | 'hybrid' | 'reference';
    relatedCount: number;
  }>;
}
```

Do not label similarity as a probability, certainty, or doctrinal authority. Show direct passages and related passages distinctly. Preserve the surrounding historical and literary context; for example, Acts 10 also concerns Peter's encounter with Gentiles, not merely food.

## 9. Routes and UI

- `/` — search-first landing page with example questions.
- `/search?q=...&translation=bsb` — shareable search results; consider privacy implications of query strings and disable third-party query tracking.
- `/bible/[translation]/[book]/[chapter]#verse-7` — chapter reader with permanent verse anchors.
- `/compare/[book]/[chapter]?verses=7-8&translations=bsb,kjv,web` — parallel comparison.
- `/explore/[verseKey]` — published cross-reference graph.
- `/admin/embeddings` — protected operational dashboard (optional after core MVP).

### Reader and anchor behavior

Render chapter content with stable DOM IDs (e.g. `id="verse-7"`), real anchor links, scroll margin for sticky headers, and highlighted target verse. Support direct loads, refreshes, copy-link actions, browser history, keyboard navigation, and reduced motion. Translation switching should preserve the canonical reference when a mapping exists; otherwise explain missing or alternate numbering. Use server-rendered chapter content where practical.

### Search results

Search input with accessible label, submit button, loading state, errors, empty state, and optional book/testament filters. Each card shows reference, exact text, translation, context link, compare action, and related passages. Avoid misleading AI-generated commentary. Use responsive layouts; allow a reading pane on desktop and a bottom reading panel on mobile. The chapter reader route remains a full page. Announce result counts and loading states for assistive technologies.

### Graph explorer

Use React Flow with verse/range nodes and edges that distinguish published cross-references from computed semantic similarity. Include source metadata on edges, an accessible list alternative, keyboard navigation, zoom controls, and bounded initial graph size (e.g. 20 nodes). Expand on demand; avoid loading the entire graph. Graph positions are UI state and not scripture facts.

## 10. Embedding migration without search downtime

Changing providers is simple at the adapter layer, but vectors from different models are not interchangeable. Re-embed the corpus and build a compatible target index.

1. Register the new immutable model configuration as `building`.
2. Deploy a compatible vector index/table if needed.
3. Run a resumable backfill while the original model continues serving traffic.
4. Verify every expected passage has a valid current-content vector; reconcile source changes that occurred during backfill via dual indexing or a final catch-up checkpoint.
5. Run the evaluation suite against old and new models. Compare quality, latency, errors and cost.
6. Mark the new model `ready` only after coverage and quality gates pass.
7. Atomically change `searchConfig.activeModelConfigId` and keep the previous configuration for rollback. Each request must pin its configuration so query and document embeddings remain compatible throughout the request.
8. Namespace or invalidate query caches by model, preprocessing version and corpus version.
9. Monitor errors and relevance after activation. Roll back by restoring the previous configuration if necessary. Retain old vectors until rollback is no longer required, then delete through a deliberate cleanup job.

Dashboard should show active provider, model, dimensions, coverage, failed jobs, last successful indexing time and migration progress. Only authorized administrators may start jobs, activate models or delete indexes. Adding an entirely new provider or dimensionality still may require code/schema deployment; the dashboard cannot invent adapters or indexes.

## 11. Security, reliability and operating cost

- Enforce server-side validation, bounded queries, per-user/IP rate limits where appropriate, concurrency caps, request timeouts and budget alerts.
- Use server-only OpenAI keys; do not embed secrets in client bundles or commit them. Use separate development and production credentials.
- Treat external scripture payloads and user queries as untrusted data. Render text safely; avoid unsanitized HTML.
- Do not allow admins to enter arbitrary network destinations for providers; use trusted configuration to avoid SSRF.
- If migrating to self-hosted Ollama, cloud-hosted services cannot reach the developer's localhost. Use a protected HTTPS gateway, authentication, rate limiting and monitored availability. Never expose raw Ollama publicly.
- Avoid logging raw search questions by default; they may reveal sensitive beliefs or personal concerns. Use aggregate metrics and a documented retention policy. Clearly disclose third-party processing if queries are sent to OpenAI.
- Track embedding tokens, search latency, failure rate, corpus coverage, job retries and degraded-mode frequency. Do not publish private query content in telemetry.
- Use Convex backups/export procedures appropriate to the deployment and test recovery. Preserve ingestion manifests and model configurations to rebuild derived indexes.
- Estimate API costs using `total input tokens / 1,000,000 × current price per million tokens`. Include overlapping passage text, query traffic, retries, and reindexing. Verify current rates; database/index storage, bandwidth and hosting are separate costs. Do not promise a zero-cost production service.

## 12. Testing and evaluation

### Unit tests

Reference parsing, normalization, canonical mapping, chunk determinism, hash changes, RRF, overlap deduplication, provider adapter response validation, dimension checks, and cache namespaces. Include missing verses, combined verse numbering, invalid references and unusual punctuation.

### Integration tests

Mock external APIs for deterministic tests. Verify idempotent ingestion, retries, partial failures, cross-reference resolution, vector lookup filtered to the active model, full-text fallback, authorization and migration rollback. Use a small real licensed fixture for end-to-end data shape verification. Keep live API tests opt-in and budget-limited.

### Search evaluation dataset

Create a human-reviewed JSON dataset with query, relevant references, relevance grades, and contextual notes. Include exact reference, keyword, natural language, ambiguous and no-result cases. Example seeds:

| Query | Candidate passages for review |
|---|---|
| What does the Bible say about eating pork? | Lev 11:7–8; Deut 14:8; Mark 7:18–23; Acts 10:9–16; Rom 14 |
| What does the Bible say about forgiving others? | Matt 6:14–15; Matt 18:21–35; Eph 4:32 |
| What does the Bible say about anxiety? | Matt 6:25–34; Phil 4:6–7; 1 Pet 5:7 |
| What does the Bible say about loving enemies? | Matt 5:43–48; Luke 6:27–36 |
| John 3:16 | John 3:16 (exact result first) |
| swine | Lev 11:7; Deut 14:8; other direct mentions |

These seeds are not exhaustive ground truth. Have reviewers check the relevance and context. Measure Recall@10, MRR, nDCG@10, duplicate rate and p50/p95 latency on a representative test set. Establish a baseline before setting production quality thresholds. As initial engineering targets, require exact valid references to resolve correctly, zero fabricated verses, complete coverage of the approved indexing corpus, and no regression beyond agreed tolerances on model migration.

### End-to-end tests

Search, navigate anchor, reload deep link, switch translation, compare passages, expand graph, keyboard-only workflow, mobile layouts, screen-reader labels, error and empty states, and provider outage fallback. Verify administrator authorization and model cutover/rollback with test configurations.

## 13. Implementation milestones

| Phase | Deliverables | Exit criteria |
|---|---|---|
| 0 — Design | Mobbin MCP research, design options, visual foundation, designs for all public screens | One direction chosen and logged in `docs/design/references.md`; final designs approved before app UI is built |
| 1 — Foundation | Repo setup, environment, lint/typecheck, schema, ADRs | Local app runs; CI passes; licenses reviewed |
| 2 — Scripture | Importer, canonical mappings, chapter reader | Approved translations imported; repeat ingestion creates no duplicates; anchors work |
| 3 — Embeddings | OpenAI adapter, model registry, batch indexing | Corpus coverage verified; vectors valid; failed jobs resume |
| 4 — Search | Reference parser, keyword/vector retrieval, fusion, results UI | Evaluation baseline recorded; exact references resolve; fallback works |
| 5 — Comparison | Translation switcher, parallel reading, context view | Canonical references preserved or unmapped cases explained |
| 6 — Relationships | Cross-reference importer, related passages, React Flow | Edges have provenance; graph bounded and accessible |
| 7 — Migration | New model configuration, backfill, validation, activation and rollback | Old search remains operational while target builds; cutover tested |
| 8 — Production | Deployment, rate limits, monitoring, privacy and licensing documentation | CI and E2E pass; security checks complete; operational runbook ready |
| 9 — Optional | Authentication, highlights, notes, bookmarks, reading plans | User data isolated and independent of embeddings |

Prioritize phases 0–5 for the first usable release. Graph and administrative UI can follow. Implement the migration architecture from the beginning, but a second provider need not be deployed for the MVP.

## 14. Definition of done

- Users can search the approved corpus using natural language and exact references.
- Search results contain verified scripture text and stable deep links, not LLM-generated verses.
- Multiple translations align via explicit canonical mappings and include required attribution.
- Search uses full-text and semantic retrieval with measured relevance and graceful fallback.
- Cross-reference links are traceable to their sources, and computed relationships are labeled.
- OpenAI can be replaced by a compatible provider without changing reader UI or canonical scripture data.
- Reindexing is resumable, model activation is atomic, and rollback is tested.
- Secrets remain server-side; accessibility, privacy, licensing and security requirements are addressed.
- Repository includes setup instructions, environment variable template, ingestion/indexing commands, tests, and a deployment/migration runbook.

## 15. Official references

- Free Use Bible API: https://bible.helloao.org/docs/
- OpenAI embeddings: https://platform.openai.com/docs/guides/embeddings
- OpenAI pricing: https://openai.com/api/pricing/
- Convex vector search: https://docs.convex.dev/search/vector-search
- Convex full-text search: https://docs.convex.dev/search/text-search
- Convex actions: https://docs.convex.dev/functions/actions
- Next.js: https://nextjs.org/docs
- Tailwind CSS: https://tailwindcss.com/docs
- shadcn/ui: https://ui.shadcn.com/docs
- React Flow: https://reactflow.dev/learn
- Ollama: https://docs.ollama.com/
- Playwright: https://playwright.dev/docs/intro

## 16. First agent task

Inspect the repository and produce a concise implementation checklist and architecture decision record. Verify the scripture source format and licenses, Convex vector index constraints, and OpenAI model configuration. Complete phase 0 (design, using the Mobbin MCP), then implement phase 1, then phase 2 with a small approved scripture fixture before running a full import. Do not silently change the product scope or add a generative chatbot. After each milestone, report changed files, commands run, test results, remaining risks, and the next implementation step.
