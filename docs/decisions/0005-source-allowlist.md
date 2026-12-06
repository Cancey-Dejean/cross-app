# 0005: Source license allowlist

Status: **Accepted.** The project owner approved the recommendations below and chose to keep the KJV disabled, 2026-11-29. Only a source marked Approved may be imported.

Evidence: [sources and limits](../sources-and-limits.md), read 2026-11-29. It records what could not be verified.

| Source | Owner's decision | Conditions |
|---|---|---|
| BSB | **Approved**, including embeddings | Credit it anyway; keep the Berean name only on unchanged text |
| WEB (`ENGWEBP`) | **Approved**, including embeddings | Show text unchanged under the WEB name |
| KJV (`eng_kjv`) | **Not approved: keep disabled** | The UK rights question is open. Revisit only after an answer from Cambridge University Press & Assessment, or a new owner decision to accept the risk or restrict UK access |
| OpenBible.info cross-references | **Approved** | CC BY 4.0 attribution and change notice; never copy the site's ESV text. This approval does not cover embedding it |
| Anything else | Not approved | Needs its own review |

No source read mentions embeddings. Approving them for BSB and WEB accepts our reading of their public-domain terms. This is an owner decision, not legal advice.

## Credit wording

Approved 2026-11-29, shown in the reader footer, each followed by "Retrieved through the Free Use Bible API on [date]."

- BSB: "Berean Standard Bible (BSB). Public domain."
- WEB: "World English Bible (WEB). Public domain. “World English Bible” is a trademark of eBible.org."

Cross-references, approved 2026-12-04 for P6.2, shown wherever a cross-reference link is, followed the same way by its chapters' retrieval date. "Bible Cross References" links to [OpenBible.info's page](https://www.openbible.info/labs/cross-references/) and "CC BY 4.0" to [the license](https://creativecommons.org/licenses/by/4.0/):

- "Cross-references: Bible Cross References by OpenBible.info, CC BY 4.0. Changes were made to the data to fit the Free Use Bible API format."

When the shown links come from chapters retrieved on different days, the date reads "between [first date] and [last date]". That form is not part of the approved wording.

## Rules

- A translation is imported or enabled only when this table approves it. `translations.enabled` defaults to false, and `translations.rightsReview` records who decided and when.
- The API's `license` object is auto-detected and is never treated as approval.
