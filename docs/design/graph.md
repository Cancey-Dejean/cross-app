# Cross-reference graph explorer

P0.6 ([issue 16](https://github.com/Cancey-Dejean/cross-app/issues/16)). Study Desk, following [the visual foundation](foundation.md). With `pnpm dev`, open `/designs/explore/MRK.7.19` (the plan's `/explore/[verseKey]`). Mark 7:21 has more references, for trying “Show more”. Built with React Flow (`@xyflow/react`).

## Layout

| Width | Default view |
|---|---|
| 1024px and up | Graph with a details panel on the right |
| Below 1024px | List, with details inside the opened row |

Graph and List can be switched at any width; the choice is in the URL (`?view=`). In the graph on narrow screens, details sit below the canvas.

## Graph

- Starting verse in navy at the center; references around it, highest dataset score first.
- First view: at most 12 references. “Show 6 more” adds up to 36 direct references.
- “Show its references” adds up to 4 from a direct reference, one hop only. It appears only for verses in the five sample chapters.
- Selecting a node or edge highlights both and shows details. The view refits when nodes are added.
- Zoom in, zoom out and fit buttons. Nodes cannot be dragged; positions are not saved.

## Published and computed links

| | Published | Computed similarity |
|---|---|---|
| Line | Solid | Dashed, labeled “computed similarity” |
| Node | Solid outline, “Published” | Dashed outline, “Computed · placeholder” |

A legend states the line styles in words. No similarity has been computed: the toggle adds one clearly marked placeholder, with no passage or score.

## Source details

Each published link shows its direction, the dataset name and ID, license, and the dataset's score. The screen says the score is not a probability or a measure of authority. We have not defined what the score's scale means. Attribution stays on screen: [OpenBible.info cross-references](https://www.openbible.info/labs/cross-references/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with the API's note that the data was reformatted.

## Accessibility

- The list holds the same passages and details as the graph.
- Each graph node is a button with a pressed state; React Flow's own node and edge focus is off to avoid double stops.
- Link type is shown by line style and words, not color.

## Known limits

- **Graph on phones:** fitted to a 375px screen, nodes are about 22px tall, under the 24px minimum target, though spaced well apart. The list is the default there, and zoom buttons are 44px. The owner decided against a phone layout for the graph (2026-12-04, [ADR 0012](../decisions/0012-graph-explorer.md#phones)).
- With many references, nodes get small until zoomed, and crowded rings may overlap lines.
- References are outgoing only, from the first verse of a range. Incoming references are not shown.
- Verse text exists only for the five sample chapters. Unresolved-reference quarantine belongs to the importer.
- Not tested in Safari or with a screen reader. The keyboard-only pass is in the browser tests (P6.4): the built graph is one Tab stop with arrow keys between nodes, which this prototype is not.

## Mobbin basis

| Reference | Used for |
|---|---|
| [Clay: workbook canvas](https://mobbin.com/screens/a6ac0216-33ab-4e7e-9e1f-3d83938c22f3?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Compact two-line nodes, corner zoom controls, quiet dotted canvas |
| [Twenty: workflow run](https://mobbin.com/screens/b94dbaba-0437-4bd4-acce-8730e1739249?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Side panel for the selected item's details |
| [Cofounder: canvas](https://mobbin.com/screens/e16a7369-dcf7-441a-aefb-0bdab51d6df6?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Selected-node state; solid and dashed lines |
| [Asana: strategy map](https://mobbin.com/screens/5c00bd42-d0ea-4828-b8ae-74510988204b?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Grouped zoom and fit controls |
| [Profound: citation network](https://mobbin.com/screens/2208a78b-e153-4a3a-ab4d-83e0bfa1fbd4?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | What to avoid: an unbounded cloud with unreadable nodes |

The list view is an original design based on the search result rows.
