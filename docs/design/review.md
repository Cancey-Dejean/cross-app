# Phase 0 design review

P0.7 ([issue 17](https://github.com/Cancey-Dejean/cross-app/issues/17)), 2026-11-29.

**Status: approved as the build reference**, with the open items below. See [Approval](#approval).

## Designs under review

| Screen | Route (`pnpm dev`) | Notes and Mobbin basis |
|---|---|---|
| Visual foundation | — | [foundation.md](foundation.md) |
| Search landing and results | `/designs/search` | [search.md](search.md) |
| Chapter reader | `/designs/bible/bsb/mark/7` | [reader-compare.md](reader-compare.md) |
| Translation comparison | `/designs/compare/mark/7?verses=14-18&translations=bsb,web` | [reader-compare.md](reader-compare.md) |
| Cross-reference graph | `/designs/explore/MRK.7.19` | [graph.md](graph.md) |

Examples A and C and the first B prototype are history, not build references.

The review used three translations. The KJV samples were removed in Phase 1, so the comparison link above now shows two.

## Consistency and Mobbin references

Each screen's notes list its Mobbin references and what was borrowed. Across the screens, the review found three names for the same link (fixed below). This review ran no new Mobbin searches and did not repeat a side-by-side visual comparison with the reference images.

## Automated check

axe-core 4.14.1 (now a development dependency), WCAG 2.0 to 2.2 A and AA rules plus best practices, in the built-in browser (Chromium). Review toolbars were excluded. A deliberately broken image was detected, confirming the check was running.

| Screen and states | First pass | After fixes |
|---|---|---|
| Search, desktop: landing, input error, results, exact reference, bad reference, no results, filtered to nothing, loading, keyword only, failed, rate limited | No violations | Not affected by the fixes |
| Search, 375px: landing, results, keyword only, loading, failed, rate limited, no results, filtered to nothing | No violations | Not affected by the fixes |
| Search bottom panel, 375px | Scroll area not keyboard reachable | No violations |
| Reader | Translation names omitted the visible codes; content outside landmarks | No violations (desktop and 375px before the focus change; desktop again after it) |
| Comparison | Content outside landmarks | No violations at 375px |
| Graph and list | Content outside landmarks | No violations at 375px |

axe could not decide color contrast for some elements (13 on desktop results). Solid color pairs were calculated separately in [the foundation](foundation.md). A passing automated check does not show that a screen is accessible.

## Fixed in this review

- Translation links are named with the code and full name.
- Reader, comparison and graph headers and toolbars are landmarks.
- The bottom panel's chapter text can be focused and scrolled by keyboard.
- With reduced motion, the bottom panel no longer slides or fades. The rule is in the loaded styles; the setting itself could not be emulated.
- Choosing a verse by keyboard moves focus to **Copy link**; **Clear** returns it to the verse. Before, Copy link came after every remaining verse.
- The link to the full chapter is called **Open chapter** everywhere. **Read in context** remains on search results, where it opens the reading pane.

## Keyboard (partial pass)

Checked with real key presses:

- Search results, desktop: the first 30 Tab stops were in a logical order with a focus indicator. Enter on a result updates the reading pane.
- Skip link: moves focus to the main content and keeps the search.
- Bottom panel: Escape closes it and focus returns to the result.
- Reader: Enter selects a verse; focus moves through the action bar and back to the verse on Clear.
- Comparison: Space toggles a translation and focus stays.
- Graph: nodes and zoom buttons are reachable, have a focus indicator, and Enter selects a node.

Not covered: every control on every screen and state.

## Responsive

Screens were designed and checked at 1280px and 375px in their own tasks. Widths between and beyond those were not reviewed.

## Open items

| Item | Detail | Proposed handling |
|---|---|---|
| Panel focus on first Tab cycle | After Close, focus reached two review-toolbar controls behind the panel once, then stayed inside on later cycles. Seen in two runs; cause unknown | Fix and test when building search (Phase 4) |
| Graph nodes on phones | About 22px tall when fitted. The list is the default and offers the same actions | Accept the list as the phone design; keep the graph as an overview. Revisit in Phase 6 |
| Safari | Not tested (deferred by decision) | Phase 1 test setup, then each UI phase |
| Screen readers | Not tested | Test with VoiceOver during each UI phase and in Phase 8 |
| No route from reader to graph | Only search results link to the graph | Decide in Phase 6 |
| Privacy note | “Questions and topics are sent to OpenAI to find passages by meaning.” Consistent with the plan, unverified against code | Verify in Phase 4 |
| Attribution and rights | Placeholder on reader and comparison; KJV rights can differ by country | License review done in Phase 1 ([ADR 0005](../decisions/0005-source-allowlist.md)). Final attribution wording in Phase 2 |
| Rate-limit wait and “direct” label | `[wait time]` placeholder; “direct” only means the sample text names pigs | Define in Phase 4 |
| `skills/` instructions | Some assumed TanStack routes, a component registry and Vite+ | Resolved in Phase 1: 7 folders removed and 5 skills updated |
| Not designed | Accounts and study tools, dark mode | Designed with their phases, or later |
| Built without a design | Embeddings admin dashboard (P7.4) and its action buttons and confirmations (P7.5): the foundation's tokens, shadcn's `sidebar-02` and `alert-dialog`, previewed at `/designs/admin` ([ADR 0014](../decisions/0014-admin-access.md)) | Next UI review |

## Approval

- Approved as the build reference: **yes**, including the open items and their proposed handling
- Approved by Cancey-Dejean (project owner), 2026-11-29
