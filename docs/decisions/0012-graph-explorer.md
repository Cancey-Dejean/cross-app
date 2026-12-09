# 0012: Cross-reference graph explorer

Status: Proposed for P6.3 ([issue 43](https://github.com/Cancey-Dejean/cross-app/issues/43)), 2026-12-04; keyboard and screen-reader access added for P6.4 ([issue 44](https://github.com/Cancey-Dejean/cross-app/issues/44)), 2026-12-04. It builds `/explore/[verseKey]` from [the approved design](../design/graph.md) on the imported cross-references ([ADR 0010](0010-cross-references.md)), with the bounds, order and credit of related passages ([ADR 0011](0011-related-passages.md)). Open questions are at the end.

## Route

- `/explore/MRK.7.19`: one canonical verse key. A key that is not a canonical verse, or any key while no credit wording is approved, shows the not-found page (status 200, as the reader's does). Since P8.4, a key whose book or chapter is not in the canon, or whose verse is past 176, gets status 404 from `src/proxy.ts` instead.
- The page renders the heading on the server (`explore:origin`); the graph is drawn in the browser, with Convex's client, as search is.
- The view (`?view=graph` or `?view=list`) is in the address. Without it: the list below 1024px, the graph from 1024px. How many references are shown and which are expanded are not in the address, as in the design.

## What is shown

| | Limit |
|---|---|
| First view | 12 direct references (`GRAPH.first`) |
| "Show more" | 6 more at a time (`GRAPH.step`), up to 36 (`GRAPH.maxDirect`) |
| "Show its references" | Up to 4 from one direct reference (`GRAPH.perHop`), one hop only |
| Expanded references | At most 8 at once (`GRAPH.maxExpanded`); "Reset" starts again |
| Nodes | At most 69 (`MAX_NODES`) |

- **Order:** the dataset's own (`rank`), as related passages are. The design put the highest score first; the owner decided on 2026-12-04 that the score is never used to order and never shown, so the design's Score row is left out.
- **Deduplication:** a reference that shares a verse with the starting verse or any node already in the graph is dropped, as in ADR 0011. Expansions are applied in the order they were asked for, so the same requests always give the same graph.
- **Expansion** reads all the verses of a range, up to 10 (`MAX_SOURCE_VERSES`), as a search result's list does. The design read only a range's first verse. A longer range says so instead.
- **Details:** the chosen passage's exact text from the readable translation with the most of its verses (`explore:passage`, loaded when chosen), Open chapter, Compare and Start graph here (from the range's first verse). A link shows its direction and its source: the dataset's name, ID and license.
- **Credit:** the approved wording and retrieval dates of the shown links' chapters, below the graph or list.
- **Entry points:** each search result's cross-reference list ("Open graph from Deuteronomy 14:8", from the passage's first verse) and the reader's selected-verse bar ("Cross-references"). Both are drawn only when credit wording is approved.

## Published and computed links

Every link shown is a published cross-reference. No similarity has been computed (embeddings, P3.4), so none is shown, and the design's placeholder toggle is left out: it would put an invented link in front of readers. The graph still draws the two kinds apart, so a computed link can be added without changing how they look: published is a solid line and a solid outline labeled "Published"; computed is dashed, labeled "computed similarity" on the line and on the node (tested). The legend states both, and says no computed similarity is shown yet.

## Keyboard and screen readers (P6.4)

- **One Tab stop.** The graph is reached with one Tab, on the last node focused (at first the selected one). Arrow keys move between nodes in the list's order: Right and Down forward, Left and Up back, Home and End to the ends; they stop at the ends. Enter or Space shows a node's details. Without this, up to 69 nodes stood between the view buttons and the details.
- **Focused nodes are kept in view.** A node focused off the canvas, or under the zoom buttons, is centered at the current zoom, at once (no animation). React Flow does this only for its own node focus, which is off here.
- **Focus after a button goes away.** "Show more" moves focus to the first reference it added; "Show its references" to the first reference it added, or to the note saying why none was; "Reset" to the starting verse (graph) or the first row (list). Before, focus fell to the page.
- **Zoom buttons.** Zoom in, Zoom out and Fit view are the app's own buttons in React Flow's panel. At the zoom limits they are marked `aria-disabled` and do nothing, instead of being disabled, which dropped focus to the page.
- **Words.** The canvas's label says how the keys work, and a line under the graph says it on screen. React Flow's own node descriptions ("use the arrow keys to move the node… press delete to remove it") are blanked: these nodes can't be moved or deleted. React Flow's arrow-key handling is off.
- **Kept:** React Flow gives the canvas `role="application"` and can't be told not to. Screen readers then pass the arrow keys to the page, which the graph needs; the list holds the same passages for reading in browse mode.

## Phones

The owner decided on 2026-12-04 to keep the list as the default below 1024px and to add no phone layout for the graph. Fitted to a 375px screen, nodes are about 22px tall and their words about 6px: the graph is an overview there. WCAG 2.5.8 is still met: the nodes are spaced far more than 24px apart, and the list on the same page does the same things.

## Cost

- **A graph:** the starting verse's edges and the two end verses of each (all of them, to count the total), then, for each expansion, up to 10 verses' edges and their targets until 4 are kept. A larger graph is a new query; the last one stays on screen until it arrives.
- **A node's text:** read only when the node is chosen, as an exact reference result is.
- Not measured against a deployment. On the dev deployment nothing shows until the full import (ADR 0010).

## Limits

- References are outgoing only, as the dataset gives them.
- Nodes are about 22px tall on a phone when the graph is fitted; the list is the default there ([Phones](#phones)).
- Up to 8 expanded references can crowd each other; their positions are not saved.
- There is no starting-verse picker: the design's was a list of its sample verses, which does not scale to every verse. Readers arrive from search and the reader, and move with Start graph here.
- New wording since the design: the entry links, the expansion messages, "(none is shown yet)" in the legend, the empty state, and the keyboard line under the graph (P6.4). Not yet reviewed as design.

## Open questions (owner)

- Computed similarity: whether and how to compute it once embeddings exist, and its wording.
- The entry points above, which settle the design review's "No route from reader to graph".
- Whether how many are shown and which are expanded belong in the address, for sharing.
