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
- Three more shapes, approved by the owner on 2026-11-30. A local rehearsal of both full translations on that date rejected 13 chapters because of them:
  - **A heading inside a verse** (seen in five BSB Song of Songs chapters, naming speakers) is stored in the verse's parts, in place, as a `heading`. It is left out of the verse's text. The reader shows it on its own line, styled like a section heading. The approved design does not cover this.
  - **A footnote on a Hebrew subtitle** (WEB Psalms 46, 90 and 145). The footnote IDs are stored with the subtitle, and its words are unchanged. The source numbers such a footnote as verse 0, which is accepted only for a footnote a subtitle refers to. The footnote's position within the title is not kept; in all three it came at the end. Footnote references in heading blocks are still rejected.
  - **A numbered verse that is only footnote references** (WEB Luke 17:36; Acts 8:37, 15:34 and 24:7; Romans 16:25). It gets no verse text, mapping or layout block, and footnote words are never used as scripture. The footnotes are kept, and the chapter records the number and footnote IDs in `wordlessVerses`. The source's verse counts include these verses, so completeness checks must too. Any other verse without words is still rejected.
- Where no translation has text for such a number (the four in Luke and Acts), there is no canonical verse. The reader skips the number, a link to it says the chapter has no such verse, and `reports:unmatchedVerses` does not list it. List these from `wordlessVerses`. Where another translation has the number (Romans 16:25, from the BSB), the reader's missing-verse note applies.
- These shapes do not change `PARSER_VERSION`: output for chapters without them is the same, so their content hashes do not change. A test pins the fixtures' hashes.
- Parts are joined with a space, except before closing punctuation and after opening punctuation. Spacing inside a source string is never changed; for example, BSB Mark 7:11 has a space before `)`.

## Verse mappings

- By default a verse maps to the canonical verse with the same number. This is a convention, not proof that they correspond.
- Other mappings go in `versification.ts` with their evidence, after review. The list is empty. WEB Romans 14:24–26 are not linked to Romans 16.
- After an import, `reports:unmatchedVerses` lists canonical verses that not every stored translation covers, for review.
- Combined verses are tested only with synthetic records; none have been seen in real data.

## Importing

- `ingestion:chapter` writes one chapter in one transaction. Unchanged content is not rewritten, so its retrieval date stays. A verse the source dropped is removed.
- `fullImport:start` fetches in steps of 8 chapters with at most 4 requests at once, retries temporary failures with backoff and jitter, writes one chapter at a time, and keeps a checkpoint (`importRuns`) and a failure log (`importFailures`). `fullImport:resume` continues a run, and `fullImport:abandon` stops one; both refuse a run that is not `running`. Without a book list it needs `confirmFull: true`. **A full translation still needs the owner's approval.**

## Reader

- `/bible/[translation]/[book]/[chapter]#verse-7` renders on the server from public, read-only queries.
- It differs from the prototype: book and chapter menus (no three-design review, by the owner's decision), no previous or next buttons, no Compare or Search links until those pages exist, a missing-verse note without the prototype's hand-written footnote quote, and source line breaks and poetry indents (not covered by the approved design).
- With Cache Components, the status is sent before the page can check the database, so an unknown address shows the not-found page, marked `noindex`, with status **200**. A true 404 would need a check in Proxy. This was measured on a production build; `next dev` answered 404 for an unknown chapter.
- The page calls `await connection()` before querying Convex. Convex's server client calls `Math.random()` when it is created, which `next dev` reports as an error during prerendering. The browser tests use a production build and do not catch this, so check the dev server log after changing how the page fetches data.

## Translation switch (Phase 5, P5.1)

[Issue 38](https://github.com/Cancey-Dejean/cross-app/issues/38). Plan section 9: switching translation keeps the canonical reference when a mapping exists, and otherwise explains missing or alternate numbering.

- `reader:chapter` returns `counterparts`: for every number the page can target (`#verse-N`), where that canonical verse is in each other readable translation (`convex/lib/counterparts.ts`). An own verse goes through the first canonical verse its text maps to; a number with no own verse (a gap note, or a number a combined verse covers) is the canonical verse of that number. Nothing is looked up by number alone.
- Each place is the other translation's book, chapter and own verse number. Where it has no text for the canonical verse, the place is the note that says so (the canonical number) and is marked `missing`. If that number is another verse there, no address names the gap, so the place has no verse and the switch opens the chapter.
- The switch (`translation-switch.tsx`) stays a row of plain links, so each switch is a page load with its own history entry and Back returns to the verse. Its addresses change with the targeted verse. A number the page does not know keeps its number, so the other translation says it has no such verse.
- The selected verse's bar says how the other translations differ there, before any switch: "not in the BSB", or "Mark 7:15 in the BSB" for another number. "Not in this translation" stays for the translation on screen. The missing-verse note's "Read verse N in the …" link uses the same places.
- Only the default mapping exists in real data, so every place today has the same chapter and number. Alternate and cross-chapter mappings are tested with synthetic exceptions (`tests/convex/counterparts.test.ts`); none is a reviewed mapping.
- Cost: two more reads for each verse on the page (its first mapping and that canonical verse), plus another translation's layout only where a verse is missing. Psalm 119, the longest chapter, adds about 350 reads to each request. Not measured against the cloud deployment.
- The verse bar's numbering notes are new wording in an approved element, not a new design. They have not been through the design review gate.
