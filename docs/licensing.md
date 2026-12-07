# Licensing

P8.5 ([issue 53](https://github.com/Cancey-Dejean/cross-app/issues/53)), 2026-12-05. A summary of what the app may use and what it must do in return. The research, with its sources and what could not be verified, is in [sources and limits](sources-and-limits.md); the owner's decisions are in [ADR 0005](decisions/0005-source-allowlist.md). This is not legal advice.

## Content

| Source | Status | What the app must do | Where it is done |
|---|---|---|---|
| Berean Standard Bible (BSB) | Approved, including embeddings. Public domain (CC0) | Nothing is required. Credit it anyway; use the Berean name only for unchanged text | Credit in the reader and comparison footers |
| World English Bible (`ENGWEBP`) | Approved, including embeddings. Public domain | Show the text unchanged under the WEB name, which is an eBible.org trademark | Credit, with the trademark line, in the reader and comparison footers |
| King James Version | **Not approved; disabled** | Nothing may be imported or shown. The UK rights question is open | `convex/lib/ingest/allowlist.ts` refuses it |
| OpenBible.info cross-references | Approved; not for embedding | CC BY 4.0: credit, license link, and a notice of changes, wherever the data appears. Never copy Bible text from OpenBible.info (it is the ESV, under copyright) | Credit under each cross-reference list, related-passages group and the graph explorer |
| Free Use Bible API | The way the texts and cross-references arrive | Honour each publisher's attribution; do not depend on the API at search time | Imported once and stored ([runbook](runbook.md#importing-scripture)) |

The approved credit wording is in [ADR 0005](decisions/0005-source-allowlist.md#credit-wording). Each credit ends with the date the text was retrieved.

## Rules that keep it so

- Only a source ADR 0005 marks Approved may be imported. `convex/lib/ingest/allowlist.ts` mirrors that table: change the record first, then the code.
- A translation is shown only when it is on the allowlist, approved and enabled (`convex/lib/translations.ts`). `rights:disable` hides one at once ([runbook](runbook.md#a-source-must-be-taken-down)).
- Scripture is shown exactly as stored. Search normalizes text for matching only and never displays it.
- No generated answers: every result is a stored passage.
- Embeddings are made only from BSB passages ([ADR 0004](decisions/0004-embeddings.md#embedding-jobs-and-coverage-p34)). Embedding another source needs its own approval.

## Before a new source

1. Research its license, as in [sources and limits](sources-and-limits.md): redistribution, storage, changes, attribution, the name, and embeddings.
2. The owner decides; record it in ADR 0005 with any conditions and credit wording.
3. Add it to the allowlist, then import it ([runbook](runbook.md#importing-scripture)).

## Open

- **The KJV in the UK:** unverified; the KJV stays disabled until the owner decides ([sources and limits](sources-and-limits.md#king-james-version-eng_kjv)).
- **Which countries the app serves:** needed for the KJV question.
- **KJV samples in Git history:** removed from `main`, still in earlier commits (owner's decision).
- **OpenBible.info's own file:** whether ADR 0005's approval covers it, if cross-references are imported from it instead of the API ([ADR 0010](decisions/0010-cross-references.md#open-questions-owner)).
- **The app's own code has no license.** The repository is public, but without a license others have no permission to reuse the code. Choosing one, or none, is the owner's decision.
- Third-party packages keep their own licenses (`node_modules/*/LICENSE`); no audit of them was made.
