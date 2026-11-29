# Sample scripture for design examples

`bsb/`: Berean Standard Bible chapters, downloaded unchanged from `https://bible.helloao.org/api/BSB/{BOOK}/{CHAPTER}.json` on 2026-11-29.
The API metadata lists the BSB as public domain (`licenseUrl`: https://berean.bible/). The full license review is still part of Phase 1.

`kjv/` holds `eng_kjv` (King James Version) and `web/` holds `ENGWEBP` (World English Bible) for the same five chapters, from the same API on the same date. The API lists both as public domain; KJV rights can differ by country, so the Phase 1 review still applies.

These files are for the design prototypes only. They are not the ingestion pipeline's source data.
