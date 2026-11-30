# Sample scripture for design examples

`bsb/`: Berean Standard Bible chapters, downloaded unchanged from `https://bible.helloao.org/api/BSB/{BOOK}/{CHAPTER}.json` on 2026-11-29.
The API metadata lists the BSB as public domain (`licenseUrl`: https://berean.bible/). The full license review is still part of Phase 1.

`kjv/` holds `eng_kjv` (King James Version) and `web/` holds `ENGWEBP` (World English Bible) for the same five chapters, from the same API on the same date. The API lists both as public domain; KJV rights can differ by country, so the Phase 1 review still applies.

These files are for the design prototypes only. They are not the ingestion pipeline's source data.

## Cross-references

`xref/` holds `open-cross-ref` for the same five chapters, downloaded unchanged from `https://bible.helloao.org/api/d/open-cross-ref/{BOOK}/{CHAPTER}.json` on 2026-11-29.
Source: [OpenBible.info cross-references](https://www.openbible.info/labs/cross-references/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The API's note: “Changes were made to the data to fit the Free Use Bible API format.” Attribution is required. The license review is still part of the plan.
