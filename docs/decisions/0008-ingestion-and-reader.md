# 0008: Ingestion and the chapter reader

Status: Accepted. The owner approved the Phase 2 plan and its five recommendations on 2026-11-29.

## Approval

- `convex/lib/ingest/allowlist.ts` mirrors [ADR 0005](0005-source-allowlist.md). Change the record first.
- `rights:approve` (internal) records who decided and enables an approved translation. `rights:disable` hides one. Nothing else enables a translation.
- The importer checks the allowlist before parsing, then requires the recorded approval, the matching translation code and the reviewed license address. Public queries also check the allowlist.

## Parsing

- Any block or field the parser has not seen is rejected and the whole chapter fails.
- Headings, Hebrew subtitles, line breaks and footnotes are stored in `chapterContents`, apart from verse text. Footnotes are stored but not shown.
- BSB marks the Psalm 3 title `descriptive` inside verse 1. It is kept in the verse's parts and shown as a title, but left out of the verse's text, so it is not searched as verse words.
- Parts are joined with a space, except before closing punctuation and after opening punctuation. Spacing inside a source string is never changed; for example, BSB Mark 7:11 has a space before `)`.

## Verse mappings

- By default a verse maps to the canonical verse with the same number. This is a convention, not proof that they correspond.
- Other mappings go in `versification.ts` with their evidence, after review. The list is empty. WEB Romans 14:24–26 are not linked to Romans 16.
- After an import, `reports:unmatchedVerses` lists canonical verses that not every stored translation covers, for review.
- Combined verses are tested only with synthetic records; none have been seen in real data.

## Importing

- `ingestion:chapter` writes one chapter in one transaction. Unchanged content is not rewritten, so its retrieval date stays. A verse the source dropped is removed.
- `fullImport:start` fetches in steps of 8 chapters with at most 4 requests at once, retries temporary failures with backoff and jitter, writes one chapter at a time, and keeps a checkpoint (`importRuns`) and a failure log (`importFailures`). `fullImport:resume` continues a run. Without a book list it needs `confirmFull: true`. **A full translation still needs the owner's approval.**

## Reader

- `/bible/[translation]/[book]/[chapter]#verse-7` renders on the server from public, read-only queries.
- It differs from the prototype: book and chapter menus (no three-design review, by the owner's decision), no previous or next buttons, no Compare or Search links until those pages exist, a missing-verse note without the prototype's hand-written footnote quote, and source line breaks and poetry indents (not covered by the approved design).
- With Cache Components, the status is sent before the page can check the database, so an unknown address shows the not-found page, marked `noindex`, with status **200**. A true 404 would need a check in Proxy. This was measured on a production build; `next dev` answered 404 for an unknown chapter.
- The page calls `await connection()` before querying Convex. Convex's server client calls `Math.random()` when it is created, which `next dev` reports as an error during prerendering. The browser tests use a production build and do not catch this, so check the dev server log after changing how the page fetches data.
