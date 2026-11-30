# 0006: Study Desk UI and design prototypes

Status: Accepted, 2026-11-29

## Decision

- The approved design is Study Desk ([foundation](../design/foundation.md), [review](../design/review.md)). On narrow screens, a search result opens the chapter in a bottom panel.
- Its colors and fonts live in `src/app/globals.css`. Light theme only.
- Prototypes stay in `src/app/designs/` as the build reference, in `*.dev.tsx` pages that production builds leave out. App code does not import from them.
