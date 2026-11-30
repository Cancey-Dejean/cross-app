# 0005: Source license allowlist

Status: **Proposed.** The project owner has not decided. Nothing may be imported until a row says Approved.

Evidence: [sources and limits](../sources-and-limits.md), read 2026-11-29.

| Source | Recommendation | Conditions | Owner's decision |
|---|---|---|---|
| BSB | Approve, including embeddings | Credit it anyway; keep the Berean name only on unchanged text | Pending |
| WEB (`ENGWEBP`) | Approve | Show text unchanged under the WEB name | Pending |
| KJV (`eng_kjv`) | Keep disabled until the UK question is settled | Ask Cambridge University Press & Assessment, or have the owner accept the risk or restrict UK access | Pending |
| OpenBible.info cross-references | Approve | CC BY 4.0 attribution and change notice; never copy the site's ESV text | Pending |
| Anything else | Not approved | Needs its own review | — |

The embeddings recommendation for BSB rests on our reading of its public-domain terms; no source read mentions embeddings.

## Rules

- A translation is imported or enabled only when this table approves it. `translations.enabled` defaults to false, and `translations.rightsReview` records who decided and when.
- The API's `license` object is auto-detected and is never treated as approval.
