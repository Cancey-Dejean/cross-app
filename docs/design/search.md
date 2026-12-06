# Search landing and results

P0.4 ([issue 14](https://github.com/Cancey-Dejean/cross-app/issues/14)). Study Desk, following [the visual foundation](foundation.md). Run `pnpm dev` and open `/designs/search`. The black bar under the navigation forces states; it is a review tool, not part of the design.

In the prototype, the empty hash stands for `/` and `#search?q=…` for `/search?q=…`. Filters, selection and the open reader are in the URL.

## States

| State | How to see it | Design |
|---|---|---|
| Landing | `/designs/search` | Headline, search, examples, one real passage, note on generated answers and OpenAI processing |
| Input error | Submit with fewer than 2 characters | Message under the field; focus returns to the field |
| Results (hybrid) | `pork` | Direct and related passages under separate headings; reading pane from 1024px |
| Exact reference | `Acts 10:9-16` | One result, labeled; no filters |
| Reference not found | `Acts 10:99` | Says why, such as the chapter's last verse |
| No results | `grace` | What happened and what to try |
| Filtered to nothing | A filter with no matches (set `t=ot&b=MRK` in the hash) | Clear filters |
| More results | `pork`: four rows, then “Show 1 more passage” | Bounded continuation |
| Loading | Show state: Loading | Row and pane placeholders, “Searching…”; no pulsing with reduced motion |
| Keyword only (degraded) | Show state: Keyword only | Notice above results, keyword matches only, retry |
| Search failed | Show state: Search failed | Question kept, retry |
| Rate limited | Show state: Rate limited | Question kept, retry; the wait comes from the service's limit, in whole seconds ([ADR 0009](../decisions/0009-search.md)) |

## Result row

Reference, translation, exact verse text (first three lines; the whole passage is in the reader), **Read in context**, **Compare** and **Cross-references**. Keyword and exact-reference results also show their match type in words. No scores and no generated text. Compare opens [the comparison](reader-compare.md) and Cross-references opens [the graph](graph.md). No cross-reference count is shown because there is no data yet.

## Decided

- **Narrow screens (2026-11-29):** the chapter opens in a bottom panel over the results, so the reader keeps their place. Escape, the close button or Back closes it. Plan section 9 was updated to match; it had said full-page navigation.

## Decisions to confirm

- **Reading pane header:** pinned.

## Decided in P4.4

- **Direct and related (2026-12-03):** direct passages were found by keyword search, alone or with search by meaning, so they use the searched words. Related passages were found by meaning alone. See [ADR 0009](../decisions/0009-search.md).
- **Privacy note (2026-12-03):** kept as written. Only text queries that are not references are sent to OpenAI, and only while a model is active.
- **Result actions:** Compare and Cross-references are left out until the comparison (P5.2) and the graph (Phase 6) exist. Each result has **Read in context** and **Open chapter** instead. **P5.2 added Compare**; Open chapter stays until Cross-references exist or the owner decides otherwise.
- **Cross-references (P6.2, 2026-12-04, not yet reviewed as design):** until the graph exists (P6.3), **Cross-references** opens a short list under the result rather than the graph. Search also adds a **Linked by cross-reference** group after the results. See [ADR 0011](../decisions/0011-related-passages.md).
- **Graph (P6.3, 2026-12-04, not yet reviewed as design):** the list ends with **Open graph from** the passage's first verse, rather than the button opening the graph. See [ADR 0012](../decisions/0012-graph-explorer.md).

## Mobbin basis

| Reference | Used for |
|---|---|
| [Miro: no results](https://mobbin.com/screens/0abc1d3d-fda5-48d7-87a0-0d2c0a95f696?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Search and filters stay in place around the empty state |
| [Render: no matching results](https://mobbin.com/screens/0da9bd06-539f-41e1-aa94-a8c78368e69a?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Plain explanation with one next step |
| [Upwork: loading](https://mobbin.com/screens/21331bb4-b5ed-4843-b7e5-0a4a7ccdca94?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Placeholders shaped like text rows |
| [Typeform: error](https://mobbin.com/screens/5794c9e8-ca65-40a4-b2d3-8ed618245921?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Short cause and a retry button |
| [FotMob: search (iOS)](https://mobbin.com/screens/5925765e-b6f3-40e4-bbc3-89b5ba62792d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Filter chips directly under the search field |
| [Evernote: search (iOS)](https://mobbin.com/screens/870126a2-d2c7-4ab6-b665-27675ca440f1?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Result count above rows with highlighted text |

The searches returned no reference used for the keyword-only notice; it is an original design using the shadcn `Alert`.

## Prototype limits

- Five sample passages; no search, ranking, paging service or rate limiter runs.
- References are only recognized for the five sample chapters, in the form “Book chapter:verse” or a verse range. Real parsing is Phase 4.
- States are forced from the review bar.
- Not tested in Safari, with a screen reader or in a full keyboard-only pass (P0.7).
