# Cross-reference fixtures

Real responses from the Free Use Bible API, stored unchanged, from `https://bible.helloao.org/api/d/{DATASET}/{BOOK}/{CHAPTER}.json`. Used by the tests. They are not a full import.

| Folder | Dataset | Chapters | Retrieved |
|---|---|---|---|
| `open-cross-ref/` | Bible Cross References | LEV 11, DEU 14, MRK 7 | 2026-11-29; identical to the API on 2026-12-04 |

Copies of the design samples in `src/app/designs/_data/xref/`. Source: [OpenBible.info cross-references](https://www.openbible.info/labs/cross-references/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), provided without warranties. The API's note: “Changes were made to the data to fit the Free Use Bible API format.” Approved in [ADR 0005](../../../docs/decisions/0005-source-allowlist.md), not for embeddings.

Why these: their chapters are in the scripture fixtures, so some references resolve (102 of 765), and the rest show quarantine. Deuteronomy 14:2 has scores below zero. None has a range into the next chapter; the tests make one up.

Tests that change a payload are made up. They are not the dataset.
