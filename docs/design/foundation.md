# Visual foundation: Study Desk

P0.3 ([issue 13](https://github.com/Cancey-Dejean/cross-app/issues/13)). This is the build reference for look and layout. The working values are in the `.theme-b` block of `src/app/designs/designs.css`; Phase 1 moves them into the app's global styles.

## Choice

**B · Study Desk**, chosen from the three P0.2 examples on 2026-11-29. Nothing from A or C is carried over.

Why it fits the plan (the recommendation made at review):

- Context is one step away: the full chapter sits beside the results, with the passage highlighted.
- The plan allows a reading pane on desktop; on mobile it now uses a bottom reading panel (decided in P0.4).
- Several passages can be checked without leaving the result list.

Accepted tradeoff: it is denser than A and works best on wide screens.

**Narrow screens:** the chapter opens in a bottom panel (decided in P0.4). Plan section 9 was updated to match. See [search screens](search.md).

## Character

A study desk: a cool off-white desk, white pages, navy ink and one yellow highlighter. Yellow is reserved for matched verses.

## Typography

| Role | Family |
|---|---|
| Interface | Schibsted Grotesk |
| Scripture | Source Serif 4 |

Both load through `next/font`, which self-hosts them. Scripture is always in the serif.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| Display | 36px, 60px from `sm`; tight tracking | 700 | Landing headline |
| Chapter title | 24px / 32px | 700 | Reading pane |
| Query heading | 18px / 28px | 600 | Top of results |
| Feature quote | 24px / 40px serif | 400 | Landing passage |
| Reading text | 18px / 36px serif | 400 | Chapter |
| Snippet | 16px / 28px serif, 3 lines | 400 | Result row |
| Reference | 16px / 24px | 600 | Result row |
| Supporting | 14px / 20px | 400, 600 for section headings | Counts, captions, headings in a chapter |
| Metadata | 12px / 16px | 400 | Translation and match label |
| Verse number | 0.65em, raised | 400 | Chapter |

Reading text stays within a 672px column.

## Color

Light theme only. Dark mode is not designed yet.

| Token | OKLCH | Hex (approx.) | Use |
|---|---|---|---|
| `--background` | `oklch(0.965 0.006 250)` | `#f0f4f7` | The desk: page and result list |
| `--card` | `oklch(1 0 0)` | `#ffffff` | The page: reader, header, selected row |
| `--popover` | `oklch(1 0 0)` | `#ffffff` | Bottom sheet and overlays |
| `--foreground` | `oklch(0.23 0.045 262)` | `#111c32` | Ink: all body and verse text |
| `--primary` | `oklch(0.3 0.085 262)` | `#152c58` | Main buttons, links, selected row |
| `--primary-foreground` | `oklch(0.98 0.005 250)` | `#f6f9fc` | Text on primary |
| `--muted` | `oklch(0.945 0.012 250)` | `#e7eef5` | Quiet fills and hover |
| `--muted-foreground` | `oklch(0.47 0.035 260)` | `#4f5b6f` | References metadata, verse numbers |
| `--border` | `oklch(0.885 0.014 252)` | `#d3dae2` | Dividers only (decorative) |
| `--input` | `oklch(0.62 0.03 255)` | `#7a8798` | Control outlines |
| `--ring` | `oklch(0.52 0.13 262)` | `#3e66b3` | Focus outline |
| `--destructive` | `oklch(0.5 0.19 27)` | `#b7191c` | Errors |
| `--mark` | `oklch(0.92 0.15 100)` | `#fce765` | Matched verses only |

### Contrast

Calculated from the OKLCH values for solid colors, against WCAG 2.2 AA: 4.5:1 for text, 3:1 for control outlines and focus. All listed pairs pass. `--input` was darkened from L 0.74 to 0.62 (it measured about 2.1 to 2.3:1), and `--destructive` was added.

| Pair | Tokens | Ratio | Needed |
|---|---|---|---|
| Body text on desk | `foreground` on `background` | 15.30:1 | 4.5:1 |
| Body and verse text on page | `foreground` on `card` | 16.93:1 | 4.5:1 |
| Verse text on highlight | `foreground` on `mark` | 13.47:1 | 4.5:1 |
| Secondary text on desk | `muted-foreground` on `background` | 6.17:1 | 4.5:1 |
| Secondary text on page | `muted-foreground` on `card` | 6.83:1 | 4.5:1 |
| Secondary text on muted fill | `muted-foreground` on `muted` | 5.82:1 | 4.5:1 |
| Button label | `primary-foreground` on `primary` | 13.00:1 | 4.5:1 |
| Links and accents on page | `primary` on `card` | 13.77:1 | 4.5:1 |
| Error text on page | `destructive` on `card` | 6.62:1 | 4.5:1 |
| Error text on desk | `destructive` on `background` | 5.99:1 | 4.5:1 |
| Control outline on page | `input` on `card` | 3.64:1 | 3:1 |
| Control outline on desk | `input` on `background` | 3.29:1 | 3:1 |
| Focus ring on page | `ring` on `card` | 5.59:1 | 3:1 |
| Focus ring on desk | `ring` on `background` | 5.06:1 | 3:1 |
| Selected-row bar | `primary` on `background` | 12.44:1 | 3:1 |

Not covered: translucent states (such as button hover) and the sheet backdrop.

## Spacing, shape and depth

- 4px base step. Common gaps: 8, 12, 16, 24 and 40px.
- Result rows and the list header pad 16px. The reading pane pads 40px.
- Radius: 10px base (`--radius`) for controls; 14px for the landing passage card.
- Structure comes from 1px dividers and the two surface colors. Shadows only on the landing card and overlays.

## Layout

| Width | Layout |
|---|---|
| 1024px and up | Results (at least 352px, 2 parts) beside the reading pane (3 parts); each scrolls on its own |
| Below 1024px | One column of results; the chapter opens in a bottom panel |

Landing: headline and search beside one real passage from 1024px; stacked below it.

## Core components

| Component | Rules |
|---|---|
| Search field | Visible outline, labeled for screen readers, button inside the field. Large on the landing page, compact above results |
| Button | shadcn `Button`; navy fill for the main action |
| Testament filter | shadcn `ToggleGroup`, outlined; the pressed item is filled navy |
| Result row | Reference, match label and translation, then a serif snippet. Selected: white fill, 4px navy left bar and `aria-current` |
| Match label | Words, never color alone: “Mentions pigs” in the sample becomes the real match type |
| Reading pane | Chapter title, translation, the highlighted range in words, then the chapter with section headings |
| Highlight | `<mark>` on matched verses. It is faint against white by design, so the highlighted range is also written in the pane title. The P0.4 screens keep the title pinned |
| Bottom sheet | shadcn `Sheet`, up to 85% of screen height, closes with Escape or the close button |
| Empty state | Dashed outline, what happened and what to try |

## Interaction and accessibility

- Focus: a solid 2px `--ring` outline, offset 2px. The search field shows it around the whole field.
- Controls are at least 24px tall; in the P0.4 screens the search button is 44px, except 36px above results from 1024px. In the P0.4 screens, filters and row actions are 44px below 1024px and 32px above.
- Selecting a result moves only the reading pane to the verse; the page stays put.
- Motion is limited to the sheet and small control transitions. With reduced motion the sheet does not slide or fade (added in P0.7).

## Not defined yet

Dark mode. Graph nodes and edges are in [the graph explorer](graph.md). Comparison columns are in [reader and comparison](reader-compare.md).
