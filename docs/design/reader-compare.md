# Chapter reader and comparison

**Changed in Phase 1:** the King James Version samples were removed while its rights are unresolved, so the prototypes now show BSB and WEB only. The descriptions below that name the KJV record the design as approved with three translations. The layout still has to support more than two.

P0.5 ([issue 15](https://github.com/Cancey-Dejean/cross-app/issues/15)). Study Desk, following [the visual foundation](foundation.md). With `pnpm dev`:

- Reader: `/designs/bible/bsb/mark/7`
- Comparison: `/designs/compare/mark/7?verses=14-18&translations=bsb,web`

These mirror the plan's `/bible/…` and `/compare/…` routes, with `/designs` in front.

## Chapter reader

- Server-rendered chapter with `id="verse-N"` anchors. Each verse number is a link.
- The targeted verse is highlighted; a bottom bar offers Copy link, Compare and Clear. If copying fails, it says to copy the address from the browser.
- Pinned bar: chapter menu, BSB/KJV/WEB switch that keeps the targeted verse, and Compare.
- A verse number that no translation has shows a message.
- One reading column at every width.

**In the app (Phase 2):** the reader at `/bible/…` differs from this prototype as listed in [ADR 0008](../decisions/0008-ingestion-and-reader.md#reader).

**In the app (Phase 5, P5.1):** the switch keeps the canonical verse, which may have another number in the other translation. The selected verse's bar also names how the other translations differ there, such as "Mark 7:16 · not in the BSB". This wording is not in the prototype and has not been reviewed as design. See [ADR 0008](../decisions/0008-ingestion-and-reader.md#translation-switch-phase-5-p51).

## Comparison

**In the app (Phase 5, P5.2):** `/compare/…` follows this design, with the differences listed in [ADR 0008](../decisions/0008-ingestion-and-reader.md#comparison-phase-5-p52): the reader's book and chapter menus, approved credits instead of the placeholder, no footnote quote in missing-verse cells, and two lines of new, unreviewed wording for verses numbered differently or combined. The reader's pinned and verse bars and each search result now link here.

- One row per verse number. From 1024px, translations are columns with pinned names; below that, they stack under each verse and are labeled.
- Chapter, verse range and translations are in the URL. At least one translation stays selected.
- An invalid range shows a message and the whole chapter.
- Differences are not highlighted: neither text is a correction of another.

## Missing and alternate numbering

| Case | Reader | Comparison |
|---|---|---|
| Mark 7:16 is not in the BSB | A note in place of the verse, with a link to a translation that has it | The note fills the BSB cell |
| WEB has Romans 14:24–26; BSB and KJV end at 23 | One note names the range. Links to 24, 25 or 26 all land on it | A note in each affected cell |

The notes quote the translations' own footnotes. The mappings are hand-written for the prototype; the app needs explicit verse mappings (Phase 2). Romans 16 is not in the sample, so the notes do not show or link its text.

## Attribution

Each screen names the translations and says the Free Use Bible API lists them as public domain. `[Attribution and rights statement from the license review]` is a placeholder. KJV rights can differ by country.

## Mobbin basis

| Reference | Used for |
|---|---|
| [Amazon: book sample](https://mobbin.com/screens/374186a9-1431-4480-8386-7c40754f5959?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Serif reading column with quiet controls |
| [Pocket: text selection (iOS)](https://mobbin.com/screens/340108ed-e7d6-4ea5-99ff-9f331c94b3be?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Actions tied to the selected passage; adapted to a fixed bottom bar |
| [Matter: highlight menu (iOS)](https://mobbin.com/screens/ee97ab8f-d8de-4f53-8e01-d7f7180ede9f?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Yellow highlight with a short action row |
| [Semrush: content review](https://mobbin.com/screens/ed82aafc-c4dc-442d-87fc-359f7347f940?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Aligned columns with pinned names, without its change highlighting |
| [Mintlify: diff view](https://mobbin.com/screens/75a194a1-ad5f-44e0-b8eb-6f78bd5598ee?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | A placeholder keeps rows aligned where text is missing |

The P0.5 search for parallel reading returned editing tools, so the comparison relies on the earlier references.

## Tested, and not

Tested in the built-in browser at 1280px and 375px: verse links, both numbering cases, translation and chapter switching, the translation checkboxes, and invalid verses. No console errors appeared in a fresh tab. Copy link's success path was tested with a stand-in clipboard; writing to the real clipboard was not (the built-in browser showed the failure message). Safari, screen readers and a full keyboard pass remain for P0.7. Prototype limits: five chapters, no footnote display, and the KJV's paragraph marks and word-level formatting are dropped.
