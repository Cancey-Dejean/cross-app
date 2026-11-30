# 0003: Canonical verse identity and mappings

Status: Accepted, 2026-11-29

## Decision

- A canonical verse key is `BOOK.CHAPTER.VERSE`, using the source's book codes (`LEV.11.7`).
- Verse labels are strings, so labels such as combined verses can be kept as the source writes them. Ordering uses a separate numeric field.
- A translation's text is stored under its own source reference and joined to canonical verses through `verseMappings`. Never assume two translations number verses alike: BSB Mark 7 has no verse 16 in the committed samples, while KJV and WEB are numbered through it.
- A missing mapping is shown as missing. Unresolved cross-references are quarantined, never guessed.

## Open

The mapping rules for combined verses and alternate canons are defined in Phase 2 against real source data.
