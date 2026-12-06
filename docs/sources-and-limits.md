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
| Cross-references | Per verse: `references` of `book`, `chapter`, `verse`, optional `endVerse`, and `score`. The docs say they are sorted by score. The meaning of `score` is **not stated** by the API docs or by OpenBible.info. OpenBible.info's own file calls the same numbers "Votes" (see below) |

**Missing verses are real.** BSB Mark 7 in the samples has no verse 16, while KJV and WEB are numbered through it, and its `numberOfVerses` is 36. Never infer verse numbers from a count or assume translations align. The API metadata also gives different totals: BSB 31,086, KJV 31,102 and WEB 31,103 verses.

**Found in Phase 2** (12 fixture chapters): `line_break` blocks may carry a `paragraph` marker; verse parts may be marked `descriptive` (BSB Psalm 3:1, a title inside the verse); WEB gives the same title as a `hebrew_subtitle` block; some verse parts begin with closing punctuation, so joining must not always add a space.

**Found in the full local rehearsal** (BSB and `ENGWEBP`, 2026-11-30):
- Each `books.json` listed the same 66 books and 1,189 chapters, numbered from 1, with no book marked apocryphal. Verse totals were 31,086 (BSB) and 31,103 (WEB), matching the API metadata above.
- The live responses for the 12 fixture chapters were byte-for-byte the same as the committed files.
- The parser first rejected 13 chapters for three formats: a heading inside a verse (BSB Song of Songs 1, 5, 6, 7 and 8; the API docs list this one), a footnote on a Hebrew subtitle, numbered verse 0 (WEB Psalms 46, 90 and 145), and a numbered verse holding only a footnote reference (WEB Luke 17:36; Acts 8:37, 15:34 and 24:7; Romans 16:25). The rules added for them are in [ADR 0008](decisions/0008-ingestion-and-reader.md).
- With those rules, all 2,378 chapters were stored: 31,086 BSB verse texts, and 31,098 WEB verse texts plus the 5 footnote-only verses. In all 66 books of each translation, these counts match `books.json`.
- No combined verse or other canon was seen.

**Verses with text in only one translation** (18, from `reports:unmatchedVerses`; for the owner's review). Matching numbers do not show that two verses have the same content, and the report cannot find differences between verses that share a number. No mapping exception has been added.
- BSB only: Romans 16:25–27.
- WEB only: Matthew 17:21, 18:11, 23:14; Mark 7:16, 9:44, 9:46, 11:26, 15:28; Luke 23:17; John 5:4; Acts 28:29; Romans 14:24–26, 16:24.
- Not in the report, because neither translation has text for them: Luke 17:36; Acts 8:37, 15:34, 24:7 (each footnote-only in WEB).

Not verified: how combined verses or alternate canons appear.

**Cross-chapter cross-reference ranges** (eight live chapters read on 2026-12-04 for P6.1: Genesis 1 and 2, Isaiah 52 and 53, Matthew 5, John 1, Psalm 119, Revelation 22). A range into the next chapter keeps only its end verse number: Isaiah 53:11 lists `ROM 4:24` with `endVerse` 1. Eight of the 5,518 references had an `endVerse` not after `verse`. Scores in these chapters and the fixtures are whole numbers, some below zero. The importer quarantines such ranges ([ADR 0010](decisions/0010-cross-references.md)).

**OpenBible.info's own file** ([OpenBible.info's own file](https://a.openbible.info/data/cross-references.zip), about 2 MB, read 2026-12-04, dated 2026-11-30). One tab-separated file: "From Verse", "To Verse", "Votes", with a CC BY header. It has the same 344,799 references as the API. Sources are single verses; targets are written in full (`Rom.4.24-Rom.5.1`). 655 target ranges leave their chapter (623 into the next, 14 further, 18 into another book). The API's one-chapter form shows 559 of them as ending before they start and makes **96 look like ordinary ranges**: the live API gives Leviticus 7:37's reference to Leviticus 1:1–5:6 as `LEV 1:1`, `endVerse` 6. The file's votes run from -85 to 1,321. In the eight sampled chapters, the API's `score` equalled the votes for 2,622 of 5,518 references, and most others were a few lower: it looks like an older snapshot of the votes. Not reviewed as a source in its own right.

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

**KJV samples removed.** On 2026-11-29, after the repository became public, the owner chose to remove the current KJV sample files. The change was made on the Phase 1 branch, merged in #59, so `main` no longer has them. They remain in Git history, in earlier commits, and copies may already exist elsewhere. The `design/phase-0` branch that also held them was deleted on 2026-12-03. History was not rewritten. This is not a rights decision: the UK question is still open.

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

**Read again on 2026-11-30**, from the [limits](https://docs.convex.dev/production/state/limits) and [local deployments](https://docs.convex.dev/cli/local-deployments) pages:
- Limits apply per team unless stated otherwise, so other projects in the team may use the same allowance. Local deployments' function calls and database bandwidth do not count. We infer that cloud development deployments do; the pages do not say so directly.
- Database storage includes rows and indexes: "Each index is priced as another copy of the table." Whether this includes the two built-in indexes, system fields or old revisions is not stated.
- Database I/O is document and index data moved between functions and the database. How index writes, repeated reads and identical replacements are counted is not stated.
- Generating or restoring a backup uses database bandwidth and data egress (1 GB a month on the free plan). The export page says an export works by taking a backup.
- The 4,096 "index ranges read" per transaction counts calls to `db.get` and `db.query`.
- When the monthly allowance resets is not recorded here. Check it in the dashboard.

The docs disagree in two places. Text term length is given as 32 bytes on one page and 32 characters on another. Search indexes per table are given as 4 on the limits page, while the text search page mentions only the 32-index total. Design for the stricter value.

Free plan, per month where it applies: 0.5 GB database storage, 0.5 GB search storage **shared by text and vector indexes**, 1 GB database I/O, 3,000 search query-GB, 1,000,000 function calls, 20 GB-hours of action compute. After limits are reached, new writes may fail.

**Phase 2 measurements, local backend, 2026-11-30.** An anonymous local backend (`precompiled-2026-11-21-cf39368`) importing both full translations from the real API. The byte counts come from the backend's function logs and exports. **They are not cloud billing figures.** The cloud import that followed is recorded below.

| Measure | Result |
|---|---|
| Scripture tables as exported JSON, both translations | 66.8 MB |
| First import, database reads and writes, with run tracking | About 385 MB. 383 MB in the first run, which rejected 13 chapters, plus about 1.6 MB to add them |
| Index rows written in the first run | About 638,000 |
| Re-run with no changes | 50.7 MB: 39.5 MB read and 11.1 MB written. Run tracking was 44.4 MB of it |
| One full pass of `reports:unmatchedVerses` (63 pages) | 62.6 MB read |
| Function calls in one pass of both translations | About 3,300 |
| Largest `ingestion:chapter` transaction | 687 KB and 2,645 documents read; at most 531 documents and 295 KB written; up to 222 ms of user code. These peaks may come from different chapters |
| Time to import one translation (first run) | Under 90 seconds. Not a guide to cloud speed |
| `reader:chapter`, uncached | Psalm 119: 359 KB. Romans 8: 88 KB. John 3: 81 KB |
| `reader:navigation`, 66 books | 28 KB |

- **Writes:** unchanged chapters wrote no documents. During the second translation's import, replacing book, chapter and verse records with identical values did not count as writes in the local figures.
- **Re-run:** a full second import with unchanged source reported all 2,378 chapters unchanged. All 2,378 `ingestion:chapter` calls logged no writes, and the 8 scripture tables were identical between exports (rows sorted). Only `importRuns` changed.
- **Storage estimate:** counting each of our indexes as another copy of its table gives about 165 MB; counting the two built-in indexes as well gives about 300 MB. This is our arithmetic from the export, and excludes any other overhead.
- **Cloud I/O estimate:** one import, one re-run, one unmatched report and checks of verse counts and chapter hashes come to about 0.55 GB of the free 1 GB a month. It is higher if index rows are billed on top of these bytes, or if the team uses the allowance for anything else.
- **Reader:** a John 3 chapter query plus the menus read about 108 KB, or roughly 9,000 such pairs per 1 GB with no other use. Actual page views, and Convex's query caching, were not measured.
- Whether the local backend enforces the same limits as the cloud was not checked.

**Cloud import, 2026-11-30.** Both translations were imported into the cloud development deployment with the code at `a4163d0`, approved by the owner: Romans first as a test, then each full translation.

| Check | Result |
|---|---|
| Romans test | 15 chapters imported and 1 unchanged in each translation. All 32 chapter hashes matched the local rehearsal, and the Romans 14 records already loaded did not change |
| Full import | Each translation: 1,168 imported, 21 unchanged, 0 failed. About 7 minutes each |
| Against the local rehearsal | All 8 scripture tables had the same content, ignoring database IDs, creation and retrieval times, and approval details |
| Completeness | 1,189 chapters each. 31,086 BSB verse texts; 31,098 WEB verse texts plus 5 footnote-only verses. All 66 book counts match `books.json`. No duplicate logical keys |
| Earlier fixture records | The 12 chapter records and 386 verse texts were identical to the export taken before the import |
| Full re-run | All 2,378 chapters unchanged. All 2,378 `ingestion:chapter` calls were logged with no writes. The 8 scripture tables were identical between exports (rows sorted); only `importRuns` changed |
| Verses in only one translation | The 18 listed above |

Usage reported by the cloud deployment's function logs (database reads plus writes):

| Work | Read | Written | Function calls logged for import functions |
|---|---|---|---|
| Import, including the Romans test | 272.0 MB | 110.5 MB | 3,324 |
| Full re-run | 39.5 MB | 11.1 MB | 3,276 |

- The first import logged about 637,000 index rows written.
- **These are not the dashboard's billing totals.** They leave out the three database exports (the scripture tables are 66.8 MB as JSON), the check queries and the reader checks.
- **Dashboard totals** are below. They cover all of the team's projects, so Cross App's own billed storage and I/O are still unknown.
- **Plan:** the owner reports that the team is on the Professional plan, which changes to the Free plan at the reset on 2026-12-01. The exact reset time is not known; the dashboard shows its dates in UTC. The [pricing page](https://www.convex.dev/pricing), read on 2026-11-30, lists 50 GB of database storage and 50 GB of monthly database I/O for Professional. The pages read did not say when a downgrade takes effect, or how it treats data or usage over the Free limits.

**Team usage on the dashboard.** From a screenshot of the Usage page that the owner shared on 2026-11-30, after the import. It was set to All Projects, for 2026-11-01 to 2026-12-01, with dates in UTC. The time it was taken, and how far the figures lag behind activity, are not known.

| Resource | Used by the team | Included (current plan) | Free plan limit (limits and pricing pages, read 2026-11-30) |
|---|---|---|---|
| Database storage | 201.97 MB | 50 GB | 0.5 GB |
| Database I/O | **22.29 GB** | 50 GB | **1 GB a month** |
| Function calls | 515K | 25M | 1M a month |
| Action compute | 0.059 GB-hours | 250 GB-hours | 20 GB-hours a month |
| Data egress | 69.87 MB | 50 GB | 1 GB a month |
| File storage | 7.41 MB | 100 GB | 1 GB |
| Search storage | 78.12 KB | 1 GB | 0.5 GB |
| Search queries | 0 query-GB | 50K query-GB | 3,000 query-GB a month |
| Deployments | 14 | 300 | 40 |

- **Database I/O is the main risk on the Free plan.** The team's total is about 22 times the monthly limit. At this period's average, about 0.74 GB a day over 30 days, 1 GB would last less than two days. The Cross App import and re-run logged about 0.43 GB; its exports, check queries and reader checks were not totalled. The screenshot does not show which projects used the rest.
- **Storage** was within the Free limit, with about 298 MB left. If the total was current, it includes Cross App's data, which would then be under the upper storage estimate of 300 MB above. Because the lag is unknown, this does not settle how storage is measured.
- If the allowance resets at midnight UTC at the end of the period shown, that is 2026-12-01 00:00 UTC. The screenshot does not show when the plan changes.

**Reader against the cloud data** (local `next dev`, the app's preview browser, 2026-11-30): a direct load, a reload, and back and forward kept the targeted verse (Mark 7); Psalm 119:176 and Revelation 22:21 were targeted; headings inside verses in Song of Songs 1 were drawn like section headings with heading level 2, and Song of Songs 5 had no sideways scrolling at 375 px; the WEB Psalm 46 title showed; WEB Romans 16 showed one note for verses 25–27 linking to the BSB; WEB Acts 8:37 said the chapter has no such verse; `/bible/kjv/mark/7` returned 404. The one console error seen was that 404, and the server log showed no errors. The earlier fixture chapters keep their earlier retrieval date in the credit line. In two earlier loads, while the preview pane was changing size, the verse in Mark 7 ended up above the view (the first load, then a reload that kept that position); the checks above were made at a fixed 1280 × 800 size. This was not Safari, and no screen reader or automated accessibility check was run on these pages.

**Capacity risk for Phase 3.** One vector per BSB verse is about 31,086 × 1,536 numbers. At 8 bytes each (the schema type is 64-bit), that is about 382 MB before passage chunks or the text index. This is our estimate: the docs read do not say how vector storage is measured. The scripture tables alone are estimated at 165–300 MB of that 0.5 GB (above), if vectors count toward database storage. A full corpus may not fit the free plan. The dashboard total above left about 298 MB of the 0.5 GB, less than the 382 MB estimate, if vectors count as database storage. Measure with a small batch before the full run. Writing those vectors would also be about 382 MB of database I/O, if writes count toward the 1 GB a month (not checked). The embedding jobs check coverage from small records rather than the vectors, so a coverage check does not read them back.

**Trial batch** (dev deployment, 2026-12-03): `passages:rebuild` built 36,519 BSB passages (verse and context) from 1,189 chapters. A job limited to 500 vectors wrote 500 and paused; OpenAI reported 24,927 tokens, about 50 per passage. At that rate the whole BSB corpus is about 1.8 million tokens, about US$0.04 at US$0.02 per million. The dashboard's database storage is a daily snapshot: the Dec 3 bar was taken before these writes and shows neither `passages` nor `embeddings_1536`. That bar puts Cross App at about 143 MB (verseTexts 74.24 MB, verseMappings 42.22 MB, verses 16.64 MB, chapterContents 9.12 MB, all other tables under 1 MB), below the 165–300 MB estimated for the scripture tables. The size of a stored vector is still to be read from a later bar.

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
| Price | US$0.02 per million tokens. No batch price for this model is listed. Phase 7's target, `text-embedding-3-large`, is about US$0.13 (the guide's 9,615 pages per dollar at about 800 tokens a page; read 2026-12-04) |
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
- How cross-reference `score` (OpenBible.info's votes, apparently an older snapshot) should be used
- Combined verses and alternate canons; whether ADR 0005's approval covers OpenBible.info's own file
- How Convex measures vector storage
