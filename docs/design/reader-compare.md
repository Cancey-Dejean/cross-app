# Chapter reader and comparison (P0.5, in progress)

With `pnpm dev`: `/designs/bible/bsb/mark/7` and `/designs/compare/mark/7?verses=14-18&translations=bsb,kjv,web`.

- Reader: verse number links (`#verse-N`), highlight, bottom bar (copy link, compare, clear), BSB/KJV/WEB links that keep the verse, per-translation footer.
- Comparison: aligned verse rows, pinned column names from 1024px, verse range and translation controls, no difference highlighting.
- Missing numbering: Mark 7:16 (not in BSB). Alternate numbering: WEB Romans 14:24-26. Explanations quote the translations' footnotes; the mappings are hand-written for this prototype.
- `[Attribution and rights statement from the license review]` is a placeholder. KJV rights can differ by country.

## Still to do

- Phone-size testing of both screens.
- Retest the comparison translation checkboxes: adding WEB by script did not change the URL, cause unknown.
- Copy link showed its failure message in the built-in browser; the success case is untested.
- Recheck the console: the Next.js `instant` warning was fixed with `instant = false`, but the log read afterward still listed it and may include older entries.
- Add the Mobbin basis, then update issue 15.
