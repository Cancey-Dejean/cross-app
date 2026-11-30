# Sources, licenses and service limits

P1.1 ([issue 18](https://github.com/Cancey-Dejean/cross-app/issues/18)). Pages read on 2026-11-29.

**How to read this.** Pages were read with an automated page reader that returns extracts and summaries. Recheck the wording on the linked page before relying on it for a legal decision. This is a research record, not legal advice. "Not stated" means the pages read did not say; it does not mean permitted. Decisions are recorded in [ADR 0005](decisions/0005-source-allowlist.md).

## Free Use Bible API

Sources: [docs](https://bible.helloao.org/docs/), [translations reference](https://bible.helloao.org/docs/reference/translations/), [datasets](https://bible.helloao.org/docs/reference/datasets/), [AO Lab terms](https://helloao.org/terms.html), [privacy](https://helloao.org/privacy.html).

| Topic | Finding |
|---|---|
| Access | No API key or account |
| Rate limits | The docs say there are no published usage limits. No number is given |
| Caching and storage | The docs' comparison table says caching, storing and downloading are allowed without expiry |
| Text licenses | Each translation has its own license. Entries carry `licenseUrl`, and may carry `licenseNotice` (attribution to show) and a `license` object. The docs say the object is auto-detected, so it is not a license review |
| Terms | The [terms](https://helloao.org/terms.html) (updated 2026-09-02) say they apply to helloao.org and do not name the API host. Whether they govern the API is **not stated**. They give no uptime guarantee, allow changes or shutdown at any time, allow blocking traffic that degrades the service, and require publishers' attribution to be honored |
| API code | Described as MIT licensed. The license file was not read |

**Consequence:** import once, store the text and its provenance, use bounded concurrency and never depend on the API at search time. This matches plan section 5.

## Source format

Checked against the 20 sample files then committed in `src/app/designs/_data/` (five chapters each of BSB, KJV, WEB and cross-references; the KJV files have since been removed) and the API docs. These chapters are a small part of the Bible, so the importer (Phase 2) must validate every payload.

| Item | Format |
|---|---|
| Chapter file | `translation`, `book`, `chapter` (`number`, `content`, `footnotes`), `numberOfVerses`, navigation links |
| `chapter.content` types | `verse`, `heading`, `line_break` in the samples. The docs also list `hebrew_subtitle` |
| Verse content parts | Plain strings, or objects with `text` and optional `poem` or `wordsOfJesus`, footnote references (`noteId`) and line breaks. The docs also list inline headings |
| Footnotes | `noteId`, `caller`, `reference`, `text` |
| Hashes | Translation and book metadata include `sha256`. What exactly is hashed was not checked |
| Cross-references | Per verse: `references` of `book`, `chapter`, `verse`, optional `endVerse`, and `score`. The docs say they are sorted by score. The meaning of `score` is **not stated** by the API docs or by OpenBible.info |

**Missing verses are real.** BSB Mark 7 in the samples has no verse 16, while KJV and WEB are numbered through it, and its `numberOfVerses` is 36. Never infer verse numbers from a count or assume translations align. The API metadata also gives different totals: BSB 31,086, KJV 31,102 and WEB 31,103 verses.

**Found in Phase 2** (12 fixture chapters): `line_break` blocks may carry a `paragraph` marker; verse parts may be marked `descriptive` (BSB Psalm 3:1, a title inside the verse); WEB gives the same title as a `hebrew_subtitle` block; some verse parts begin with closing punctuation, so joining must not always add a space.

The `books.json` listing has not been fetched. The importer's checks for it follow the API docs and are tested only with synthetic listings.

Not verified: whether a cross-reference range can cross a chapter boundary (`endVerse` is a single number in the samples), and how combined verses or alternate canons appear.

## Translations

### Berean Standard Bible (`BSB`)

Sources: [terms](https://berean.bible/terms.htm), [licensing](https://berean.bible/licensing.htm).

| Right | Finding |
|---|---|
| Status | Dedicated to the public domain on 2023-04-30; the terms link to CC0 1.0 |
| Redistribution, offline storage, changes | The terms permit all uses, including adaptation, free or commercial. Offline storage is not named separately |
| Attribution | Appreciated, not required |
| Name | Verbatim copies may use the Berean name. The publisher asks that variants not use it |
| Embeddings or AI | Not mentioned. Allowing embeddings is our reading of CC0 and "all uses" |

### World English Bible (`ENGWEBP`)

Sources: [worldenglish.bible](https://worldenglish.bible/), [legal status](https://eBible.org/eng-web/copyright.htm), [eBible entry](https://ebible.org/Scriptures/details.php?id=engwebp) (updated 2026-10-30).

| Right | Finding |
|---|---|
| Status | Public domain |
| Redistribution and offline storage | Broadly permitted, including copying, distributing, selling, backing up and posting online |
| Changes | Allowed, but changed text must not be called the World English Bible. The name is an eBible.org trademark, permitted for faithful copies |
| Attribution | Not stated as required |
| Embeddings or AI | Not mentioned. Allowing embeddings is our reading of the public-domain status |

**Consequence:** show verse text unchanged under the WEB name. Search normalization is internal and is never displayed as scripture. The trademark wording refers to faithful copies published on eBible's own sites; our copy comes through the Free Use Bible API, and it was not compared with eBible's text.

### King James Version (`eng_kjv`)

Source read: [eBible entry](https://ebible.org/Scriptures/details.php?id=eng-kjv2006) (updated 2026-11-15). It is not a UK or rights-holder source.

| Right | Finding |
|---|---|
| Outside the UK | eBible says it is public domain |
| In the UK | eBible says Crown letters patent require permission to print it, or to import printed copies, and names Cambridge University Press, Oxford University Press and Collins as holding printing rights |
| Online display in the UK | **Unverified.** The eBible page does not address it. Cambridge's two rights pages refused the request (HTTP 403). A web search found no official guidance, only secondary sources, which disagree on some details |
| Quotation limits and attribution wording | **Unverified** |
| Embeddings or AI | Not mentioned |

**Open:** confirm with Cambridge University Press & Assessment, or decide how to treat UK visitors.

## Cross-references (`open-cross-ref`)

Sources: [OpenBible.info](https://www.openbible.info/labs/cross-references/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [legal code](https://creativecommons.org/licenses/by/4.0/legalcode), [API datasets](https://bible.helloao.org/docs/reference/datasets/).

| Topic | Finding |
|---|---|
| License | The page says content is under a Creative Commons Attribution license unless noted, and links to CC BY 4.0. The text itself names no version. The API metadata also says CC BY 4.0 |
| Underlying sources | Mostly public-domain sources, especially the Treasury of Scripture Knowledge; other OpenBible.info data seeded the votes. No further third-party terms are stated |
| Bible text on that site | ESV quotations are Crossway's copyright and are outside this license. **Do not copy verse text from OpenBible.info** |
| Redistribution, storage, changes | Allowed by CC BY 4.0 with attribution. No extra legal or technical restrictions may be placed on the licensed material |
| Embeddings or AI | Not mentioned. The plan does not embed this dataset |
| Credit line | None given on the page |

**Attribution required.** CC BY 4.0 section 3(a) asks for: the creator, any supplied copyright notice, a license notice and link, a disclaimer notice, a link to the source, and a statement of changes, keeping earlier change notes. Proposed wording, to show wherever the data appears or on a linked sources page:

> Cross-references from [OpenBible.info](https://www.openbible.info/labs/cross-references/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), provided without warranties (see the license). Changed to fit the Free Use Bible API format. [Describe Cross App's own changes.]

### The committed sample files

The samples were committed before this review. The repository was private when first checked during Phase 1 and **was public later the same day** (checked 2026-11-29). The BSB and WEB findings above support keeping those files. The cross-reference samples need the attribution already in `src/app/designs/_data/README.md`.

**KJV samples removed.** On 2026-11-29, after the repository became public, the owner chose to remove the current KJV sample files. The change is made on the Phase 1 branch, so `main` keeps showing them until it is merged. They remain in Git history, including earlier commits and the `design/phase-0` branch, and copies may already exist elsewhere. History was not rewritten. This is not a rights decision: the UK question is still open.

## Convex limits

Sources: [limits](https://docs.convex.dev/production/state/limits), [vector search](https://docs.convex.dev/search/vector-search), [text search](https://docs.convex.dev/search/text-search), [indexes](https://docs.convex.dev/database/reading-data/indexes), [pricing](https://www.convex.dev/pricing).

| Limit | Value |
|---|---|
| Vector dimensions | 2 to 4,096; one fixed size per index |
| Vector indexes per table | 4; they count toward 32 indexes per table |
| Vector filter fields | 16; filters support equality and `or`, up to 64 expressions |
| Vector results | 1 to 256 (default 10), returning ID and score |
| Where vector search runs | Actions only |
| Text index | 1 search field, up to 16 filter fields |
| Text query | 16 terms, 8 filters, at most 1,024 results scanned |
| Indexes | 32 per table, 16 fields each |
| Document | 1 MiB; arrays up to 8,192 elements |
| One transaction | 16 MiB read, 16 MiB written, 32,000 documents scanned, 16,000 written, 4,096 index ranges; 1 second of user code in queries and mutations |
| Unique indexes | No such feature is described. Enforce uniqueness in mutations |

The docs disagree in two places. Text term length is given as 32 bytes on one page and 32 characters on another. Search indexes per table are given as 4 on the limits page, while the text search page mentions only the 32-index total. Design for the stricter value.

Free plan, per month where it applies: 0.5 GB database storage, 0.5 GB search storage **shared by text and vector indexes**, 1 GB database I/O, 3,000 search query-GB, 1,000,000 function calls, 20 GB-hours of action compute. After limits are reached, new writes may fail.

**Phase 2 measurement.** The 12 fixture chapters on a local backend (386 translation verses) came to about 967 bytes per translation verse (text, mapping and chapter layout) plus 231 bytes per canonical verse, as exported JSON. Scaled to the API's 31,086 BSB and 31,103 WEB verses, and assuming about 31,100 canonical verses, that is **about 67 MB**. This is a rough estimate: it excludes indexes and Convex's own overhead, and six chapters may not be typical.

Reading uses the free plan's database I/O too. We estimate on the order of 100 KB read per uncached chapter view with both translations, from record sizes; actual usage and Convex's query caching were not measured.

**Capacity risk for Phase 3.** One vector per BSB verse is about 31,086 × 1,536 numbers. At 8 bytes each (the schema type is 64-bit), that is about 382 MB before passage chunks or the text index. This is our estimate: the docs read do not say how vector storage is measured. A full corpus may not fit the free plan. Measure with a small batch before the full run.

### Development without an account

[Local deployments](https://docs.convex.dev/cli/local-deployments) are in beta and work without an account. The first run downloads a backend binary. The backend runs only while `npx convex dev` runs and keeps state in `.convex/`. [`convex-test`](https://docs.convex.dev/testing/convex-test) is an in-memory mock for unit tests and does not enforce size or time limits. [Code generation](https://docs.convex.dev/cli) may need to talk to a deployment, and the generated files [should be committed](https://docs.convex.dev/cli/reference/codegen).

A local deployment is not a cloud development deployment.

`convex dev` can offer to add AI instruction files to a project. `convex.json` turns this off.

## OpenAI embeddings

Sources: [guide](https://developers.openai.com/api/docs/guides/embeddings), [API reference](https://developers.openai.com/api/reference/resources/embeddings/methods/create), [model](https://developers.openai.com/api/docs/models/text-embedding-3-small), [pricing](https://developers.openai.com/api/docs/pricing), [data controls](https://developers.openai.com/api/docs/guides/your-data), [deprecations](https://developers.openai.com/api/docs/deprecations).

| Topic | Finding |
|---|---|
| Model | `text-embedding-3-small`. The only snapshot listed has that name, so a model revision cannot be pinned by date |
| Dimensions | 1,536 by default; `dimensions` can reduce it |
| Input limits | 8,192 tokens per input; 2,048 inputs and 300,000 total tokens per request; no empty strings |
| Similarity | The guide says vectors are normalized to length 1 and recommends cosine similarity |
| Price | US$0.02 per million tokens. No batch price for this model is listed |
| Rate limits | Depend on the account tier; check the account's own limits before backfilling |
| Deprecation | No notice found. Part of the deprecations page was read only as a summary |
| Data use | Not used for training by default; abuse-monitoring logs kept up to 30 days |

No OpenAI call is made in Phase 1. The privacy note about sending questions to OpenAI is checked against the code in Phase 4.

## CI limits

Source: [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The page states that standard hosted runners are free for public repositories, which this one now is. While it was private, the first CI job did not start; GitHub reported failed payments or a spending limit. After the repository became public, rerunning it passed.

For private repositories, the page states included compute as money: US$12 a month on GitHub Free and US$18 on Pro, with Linux 2-core runners at US$0.006 a minute (about 2,000 and 3,000 minutes by our arithmetic). The account's plan was not checked. Use Linux runners; macOS runners cost about ten times as much.

## Still unverified

- KJV online display, quotation limits and credit wording in the UK
- Whether AO Lab's terms apply to the API host
- The meaning and range of cross-reference `score`
- Cross-chapter cross-reference ranges, combined verses and alternate canons
- How Convex measures vector storage
