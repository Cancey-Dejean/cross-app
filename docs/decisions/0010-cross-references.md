# 0010: Cross-reference import

Status: Proposed for P6.1 ([issue 41](https://github.com/Cancey-Dejean/cross-app/issues/41)), 2026-12-04. It follows plan section 5, step 6: keep direction, source and score, and quarantine unresolved references rather than fabricate mappings. The open questions at the end are the owner's.

## Source and approval

- `convex/lib/ingest/datasets.ts` mirrors [ADR 0005](0005-source-allowlist.md), which approved the OpenBible.info cross-references (`open-cross-ref`), not for embeddings. Change the record first.
- The importer checks the allowlist before parsing, then checks that the payload names the same dataset, the reviewed license address (CC BY 4.0) and the API's change notice ("Changes were made to the data to fit the Free Use Bible API format."). CC BY 4.0 asks us to keep earlier change notes, so a different notice is a reason to review the terms again, and the chapter is rejected.
- Requests go only to `https://bible.helloao.org/api/d/<approved id>/…`, built from known book codes and chapter numbers.
- Credit wording was approved on 2026-12-04 for P6.2 ([ADR 0005](0005-source-allowlist.md#credit-wording)). Without it, nothing may show the links.

## What is stored

- **`crossReferences`**: one edge per resolved reference: source verse, target start and end verse (equal for one verse), dataset, `relationType: "published"`, the dataset's raw `score`, and `rank`, its position in the dataset's list for that verse, counted from 0. The dataset lists references by score; `rank` keeps its order where scores tie. The direction is the dataset's: from the verse that lists the reference to its target. No reverse edge is made.
- **`crossReferenceChapters`**: one record per imported dataset chapter, with its provenance: the address it was fetched from, the retrieval date, the dataset version (the payload's `dataset.sha256`), the content hash, and how many references were stored and quarantined. Every edge and every quarantined reference points at it (`importId`). Provenance is kept once per chapter rather than copied onto each of about 345,000 edges.
- **`crossReferenceQuarantine`**: each reference that was not stored as an edge, with the source verse's key, `rank`, the reference exactly as the dataset gave it (as JSON) and the reason. `reports:quarantinedCrossReferences` lists them by reason.
- **`crossReferenceRuns`** and **`crossReferenceFailures`**: the resumable run's checkpoint and failure log, as for scripture.

## Resolution

- A reference becomes `BOOK.CHAPTER.VERSE` keys in the dataset's numbering and is looked up in `verses`. It resolves only if the source verse, the target and, for a range, its last verse already exist. The importer never creates a verse.
- A canonical verse exists if any approved translation has it, so a reference to Mark 7:16 resolves with the WEB imported, though the BSB leaves it out.
- Matching by key is a convention, as with the default verse mapping in [ADR 0008](0008-ingestion-and-reader.md): it is not proof that the dataset numbers verses as the translations do.
- Only the ends of a range are checked. A range is stored as its first and last canonical verse; verses inside it are not listed.

## Quarantine reasons

| Reason | Meaning |
|---|---|
| `invalidReference` | An unknown field, a book outside the 66-book canon, a number that is not a positive whole number, or a score that is not a number |
| `crossChapterRange` | `endVerse` is not after `verse`. See below |
| `unknownSourceVerse` | No canonical verse has the source verse's key |
| `unknownTargetVerse` | No canonical verse has the target's key |
| `unknownTargetEnd` | The target exists, but the range's last verse does not |
| `duplicate` | The same target is listed again for the same verse; the first is kept |

A chapter in a shape the parser has not seen (an unknown field on a verse entry, verses out of order or repeated, totals that do not match `numberOfVerses` and `numberOfReferences`) is rejected whole, as scripture chapters are.

**Cross-chapter ranges.** The API gives a range as one chapter with an `endVerse`. A range into the next chapter keeps only the end verse number, so the end chapter is lost. Live chapters read on 2026-12-04 show it: Isaiah 53:11 lists `ROM 4:24`, `endVerse` 1 (presumably Romans 4:24–5:1), and Matthew 5:7 lists `EPH 4:32`, `endVerse` 1. Eight live chapters (Genesis 1 and 2, Isaiah 52 and 53, Matthew 5, John 1, Psalm 119, Revelation 22) held eight such references among 5,518. The fixtures have none. They are quarantined: reading them as "into the next chapter" would be a guess.

**What OpenBible.info's own file shows** (read 2026-12-04). [OpenBible.info's own file](https://a.openbible.info/data/cross-references.zip), dated 2026-11-30, is one tab-separated file of "From Verse", "To Verse" and "Votes" with the same 344,799 references. It writes every range with both ends, such as `Rom.4.24-Rom.5.1`, and every source is a single verse.
- All eight sampled cases are ranges into the next chapter there, such as Romans 4:24–5:1 and Ephesians 4:32–5:1.
- 655 target ranges leave their chapter: 623 into the next chapter, 14 across several chapters (Leviticus 1:1–5:6) and 18 into another book (Leviticus 27:34–Numbers 1:1). Reading every such range as "into the next chapter" would be wrong for 32.
- **The API's form shows only 559 of them**: those whose end verse is not after the start. The other 96 look like ranges inside one chapter. Leviticus 7:37 lists Leviticus 1:1–5:6 in the file, and the live API gives `LEV 1:1`, `endVerse` 6. This importer stores that as Leviticus 1:1–6, which is wrong. Where the end verse is past the start chapter's last verse (Leviticus 7:21 gives `LEV 12:1`, `endVerse` 59, for Leviticus 12:1–13:59), it is quarantined as `unknownTargetEnd` instead. The API alone cannot tell these apart; how many of the 96 would be stored wrongly was not counted.

## Importing

- `crossReferences:chapter` writes one chapter in one transaction. It resolves every reference first, then hashes what it would write. If the hash matches the stored chapter's, nothing is written, so the retrieval date stays. Otherwise it updates the chapter record, inserts new edges, replaces edges whose score or rank changed, deletes edges the dataset dropped or that no longer resolve, and replaces the chapter's quarantined references.
- Because the hash covers resolution, re-running a chapter after more scripture is imported stores the references that now resolve. **Import scripture first**; cross-references imported before it are quarantined as `unknownSourceVerse` until re-run.
- `crossReferences:start` reads the dataset's `books.json`, then fetches in steps of 8 chapters with at most 4 requests at once, retries temporary failures, writes one chapter at a time and keeps a checkpoint and a failure log. `resume` and `abandon` work as in `fullImport`. Without a book list it needs `confirmFull: true`. **A full import still needs the owner's approval.**
- Psalm 119, the largest chapter seen, has 2,084 references and 1,680 distinct verse keys to look up: about 1,700 index ranges in one transaction, under Convex's 4,096. Not measured against a deployment.

## Cost

- A stored edge measured about 357 bytes as JSON in convex-test; a quarantined reference about 288. The dataset lists 344,799 references, so edges alone are about 120 MB as JSON. The `verses` table took about 2.3 times its JSON size on the dashboard (16.64 MB for about 7 MB of JSON), so edges may take about 280 MB with their indexes. That is about all of the Free plan's remaining space (about 298 MB, before vectors). Not measured.
- Writing them is about as much database I/O. A re-run with nothing changed reads every chapter's verse keys and existing edges but writes nothing.

## Open questions (owner)

- ~~Cross-reference credit wording~~: approved 2026-12-04 ([ADR 0005](0005-source-allowlist.md#credit-wording)).
- How to use `score`. The file calls it "Votes" (-85 to 1,321). In the eight sampled chapters the API's score equalled the file's votes for 2,622 of 5,518 references, and most others were a few lower, so the API's looks like an older snapshot of the same votes. It is stored as given and not used to rank or filter. P6.2 orders by `rank`, the dataset's own order, by the owner's decision of 2026-12-04 ([ADR 0011](0011-related-passages.md)). Fixture scores run from -2 to 186.
- Cross-chapter ranges, and the 96 the API shows as ordinary ranges: keep importing from the API (559 quarantined, and up to 96 possibly stored with the wrong end), or import from [OpenBible.info's own file](https://a.openbible.info/data/cross-references.zip), which gives all 655 in full with current votes. The file is the same dataset from its creator, but ADR 0005 reviewed the API's copy, so whether that approval covers the file is the owner's decision. It would also need its own parser and download step.
- Whether the full dataset fits the storage plan, and whether to import all of it.
