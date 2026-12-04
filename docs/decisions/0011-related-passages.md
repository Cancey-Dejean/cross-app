# 0011: Related passages

Status: Proposed for P6.2 ([issue 42](https://github.com/Cancey-Dejean/cross-app/issues/42)), 2026-12-04. It follows plan section 8, step 7: expand the best results by one hop of published cross-references, bounded, deduplicated and labeled apart from them. The owner decided on 2026-12-04 to approve the credit wording ([ADR 0005](0005-source-allowlist.md#credit-wording)), to keep the dataset's own order, and to show cross-references both under each search result and as a separate search group.

## What is shown

- **Under each search result:** a **Cross-references** button opens the passage's published cross-references, loaded only then (`related:forPassage`). It shows 5, then up to 10 (`PER_PASSAGE`) with "Show more", and says how many there are in all when there are more. Each has its reference, linked to the chapter reader, the translation and the first two lines of its exact text.
- **In search results:** a group headed **Linked by cross-reference**, after the direct and related passages and "Show more". Each row says which result lists it ("Cross-reference of Deuteronomy 14:8") and opens in the reading pane like any result. The status line still counts only the results. An exact reference adds no group; its own list is under it.
- **Credit:** the approved wording and the retrieval date of the chapters the shown links came from, under each list and the group.
- **Never shown:** the dataset's score. A passage's own verses are never listed as its cross-reference.

## Order

The dataset's own order: `rank`, the position in OpenBible.info's list for the source verse ([ADR 0010](0010-cross-references.md)). The score is not read. For a passage of several verses, every verse's first reference comes before any verse's second, and ties go to the earlier verse. That merge is ours; the dataset only orders each verse's list.

## Bounds and deduplication

| | Limit |
|---|---|
| A passage listed under a result | At most 10 verses (`MAX_SOURCE_VERSES`). Contextual passages have at most 8; a longer reference says so instead |
| Edges read per source verse | 1,000 (`MAX_EDGES_PER_VERSE`). The index is not in the dataset's order, so a verse with more would lose some at random. The most in the fixtures is 31 (Mark 7:21); Psalm 119 averages 12 a verse. The full dataset's largest was not counted |
| References listed under a result | 10 (`PER_PASSAGE`) |
| Search expansion | The first 3 results, at most 2 references each, 6 in all (`EXPANSION`) |

A reference is dropped if it shares a canonical verse with the passage itself or with a reference kept before it, as search results are ([ADR 0009](0009-search.md)). In the search group it is also dropped if it shares a verse with any result, shown or behind "Show more", and kept only inside the search's book and testament filters. Verses are compared by canonical order across books, so a range that overlaps another in part is dropped too.

## Text

Each reference is shown like an exact reference result: the stored text of its verses from the readable translation that has the most of them, the BSB unless it leaves some out. Nothing is reworded or generated.

## No credit, no links

`datasetCredit` returns the approved wording from `convex/lib/ingest/datasets.ts`. Without it, both functions return nothing and the button is not drawn (tested with the wording removed).

## Cost

- **A list:** for each source verse, its edges (about a dozen on average), then the two end verses of each target until the list is full, then the text of the shown targets in each readable translation. A list is read only when opened.
- **Every text search:** the same for up to 3 results' verses, stopping after 2 references each, plus one more function call. Evaluation runs the public path, so its latency includes it.
- Not measured against a deployment. On the dev deployment nothing shows until the full import (ADR 0010).

## Limits

- The order is OpenBible.info's, by votes; it is not a measure of relevance to the query.
- A reference whose range really runs into the next chapter is quarantined, and up to 96 may be stored with the wrong end ([ADR 0010](0010-cross-references.md#quarantine-reasons)).
- The search group's wording, the button and the list are new and have not had a design review.
- Only outgoing references are listed, as the dataset gives them; references to a passage from elsewhere are not.
