# Design references

Mobbin research for P0.1 ([issue 11](https://github.com/Cancey-Dejean/cross-app/issues/11)). Notes come from the preview images. Mobbin is the source of the patterns; no assets are copied into this repo.

## Search landing

| Reference | Borrow | Leave out |
|---|---|---|
| [Elicit: question entry](https://mobbin.com/screens/b409307c-ba80-4106-bd17-d702b165087f?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | One large question field in a narrow centered column, with a few full-sentence example questions below | Research report and review upsells |
| [Surfshark Search](https://mobbin.com/screens/1ab6c44c-6a86-407f-b41d-08b26ad839de?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Restraint: name, one line of purpose, one field. The one-line slot could carry a privacy note | So little guidance that new users get no examples |
| [Perplexity Academic](https://mobbin.com/screens/00fc974e-2367-4479-a8dc-3e0a919604b2?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Short topic shortcuts under the field | Sidebar, model picker, voice and image cards; reads as a chat assistant |

## Search results

| Reference | Borrow | Leave out |
|---|---|---|
| [Sana: search](https://mobbin.com/screens/770670e1-c355-47c3-b855-87f507721bc8?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Query stays at top, filter chips directly below, flat rows with dividers and a text snippet | App sidebar and file icons |
| [Substack: search](https://mobbin.com/screens/bb39052c-33ec-48e9-add4-c57a0230dd54?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Single centered result column with tabs and compact filters. Tabs could separate direct and related passages | Thumbnails and promotional right rail |
| [Slite: search](https://mobbin.com/screens/0198e487-5699-486c-8052-9ebe4a153ab4?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Dense rows: title, location path, snippet. Maps to reference, translation, verse text | Overlay presentation; results need a shareable page. Verse text should not be faded or cut to one line |
| [Elicit: results](https://mobbin.com/screens/b37db9fe-d75a-402e-a43a-30a7700b69dd?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Nothing for layout | Generated summaries and relevance commentary, which the plan rules out |

## Chapter reader

| Reference | Borrow | Leave out |
|---|---|---|
| [Amazon: book sample](https://mobbin.com/screens/374186a9-1431-4480-8386-7c40754f5959?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Serif body text, generous line height, quiet chrome, text settings in one `Aa` control | Two-page spread and paging; chapters need to scroll so verse anchors work |
| [Apple Books (iOS)](https://mobbin.com/screens/d6766fdb-6038-4359-99d3-adf6a50ca363?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Soft inline highlight that keeps text readable, for the targeted verse | Native-only controls |
| [Headway (iOS)](https://mobbin.com/screens/695fe217-362c-46f9-97b5-fcd4503e31db?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Warm background, large serif, share action beside a quoted passage | Read/listen toggle (audio is out of scope) |
| [Substack (iOS): display settings](https://mobbin.com/screens/8f219955-1980-4cf8-aac2-840eea740d4d?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Bottom sheet for font and text size on small screens |  |

## Translation comparison

| Reference | Borrow | Leave out |
|---|---|---|
| [Semrush: content review](https://mobbin.com/screens/ed82aafc-c4dc-442d-87fc-359f7347f940?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Equal columns, sticky version headers, numbered blocks aligned row by row | Red and green difference highlighting. Translations are not corrections of each other |
| [Mintlify: diff view](https://mobbin.com/screens/75a194a1-ad5f-44e0-b8eb-6f78bd5598ee?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | A visible placeholder keeps rows aligned where one side has no line; adapt for missing or combined verses | Code styling and change markers |

## Cross-reference graph

| Reference | Borrow | Leave out |
|---|---|---|
| [Clay: workbook canvas](https://mobbin.com/screens/a6ac0216-33ab-4e7e-9e1f-3d83938c22f3?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Compact two-line nodes, zoom and fit controls in a corner, quiet dotted canvas | Creation toolbar and editing menus |
| [Twenty: workflow run](https://mobbin.com/screens/b94dbaba-0437-4bd4-acce-8730e1739249?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Side panel with details of the selected item; use for source and provenance | Two side panels at once |
| [Cofounder: canvas](https://mobbin.com/screens/e16a7369-dcf7-441a-aefb-0bdab51d6df6?utm_source=claude&utm_medium=ai-assistant&utm_source_platform=mcp) | Clear selected-node state; solid and dashed lines look distinct, a starting point for published versus semantic edges | Large images in the panel |

## Gaps

- The one Bible-specific search on each surface returned no dedicated Bible study product among its results: web search results gave general search screens, and iOS reading gave general readers.
- The comparison results were revision and diff tools, not parallel reading. Only their alignment is useful.
- The graph results were workflow builders, not reference explorers.
- Still to research: loading, empty, error and degraded-search states; mobile search and comparison; the accessible list alternative to the graph.

## Working principles (proposed)

1. Verse text is the largest, clearest thing on every result.
2. No chat layout, assistant voice or generated summaries.
3. Direct and related passages are separated by more than color, and so are published and semantic edges.
4. Scripture in a serif; controls in a sans serif.

## Design medium

**Decided: coded prototypes** that can be clicked through, on a development-only `/designs` route in Next.js, using Tailwind CSS v4 and shadcn/ui. The route stays out of public navigation and production builds.

- This needs a minimal app scaffold during Phase 0. The rest of the setup (Convex, pinned tooling, CI) stays in Phase 1.
- A Paper or Figma canvas was the alternative; it would test less real behavior.
- Gaps listed above are researched as part of the screen design tasks (P0.4 to P0.6).

## P0.2 design examples

Three examples of the search landing, results and reader. Run `pnpm dev` and open `/designs`. The route's description of each lists its Mobbin basis and tradeoff. **B · Study Desk was chosen in P0.3.** See [the visual foundation](foundation.md).

| Example | Layout | Reader |
|---|---|---|
| A · Reading Room | One column, references in the margin | Separate full page |
| B · Study Desk | Results beside a reading pane; bottom panel on narrow screens | Opens beside results |
| C · Canon Atlas | 66-book map above results in canon order | Expands in place |

The examples use five hand-picked BSB passages. No search or ranking runs.

### Known limits of the prototypes

- Loading, error and degraded-search states are in [the P0.4 search screens](search.md).
- A tries direct and related passages as separate groups; B and C label each result instead.
- B's testament filter is not kept in the URL.
- C's map markers are only a few pixels wide on phones. The result list gives the same access, but the markers need larger targets if C is chosen.
- Buttons and headings use sentence case.
- Translation comparison and the graph are designed in P0.5 and P0.6.
