# Scripture fixtures

Real responses from the Free Use Bible API, stored unchanged, from `https://bible.helloao.org/api/{TRANSLATION}/{BOOK}/{CHAPTER}.json`. Used by the tests and the throwaway local backend. They are not a full import.

| Folder | Translation | Chapters | Retrieved |
|---|---|---|---|
| `BSB/` | Berean Standard Bible | LEV 11, DEU 14, MRK 7, ACT 10, ROM 14, PSA 3 | 2026-11-29 |
| `ENGWEBP/` | World English Bible | The same six | 2026-11-29 |

Both are approved in [ADR 0005](../../../docs/decisions/0005-source-allowlist.md). Add no other translation without approval. All but Psalm 3 are copies of the design samples in `src/app/designs/_data/`.

Why these: Mark 7 (BSB has no verse 16), Romans 14 (WEB runs to 26, BSB to 23), Psalm 3 (a title given as a Hebrew subtitle in WEB and inside verse 1 in BSB), and headings, footnotes and poetry.

Tests that change a payload, and records marked synthetic, are made up. They are not scripture.
