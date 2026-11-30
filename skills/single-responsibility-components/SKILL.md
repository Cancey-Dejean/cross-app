---
name: single-responsibility-components
description: >-
  Split UI into parts that each do one job. Use when asked to split, decompose,
  refactor or componentize a component, when a function renders a deep JSX tree
  with several jobs (layout, text, media, actions, state), or when writing a new
  component in this project.
---

# Single-Responsibility Components

Build a screen from small parts. **Each part does one job.** Compose parts instead of adding more JSX to one function.

A part is a job, not an element. A small component that renders a label and its value is fine; do not create a wrapper component for every `div`.

## What Gets Its Own Part

Split where the **job** changes:

| Job                  | Examples                          |
| -------------------- | --------------------------------- |
| Root / landmark      | `ReaderHeader`, `SearchResults`   |
| Layout               | `DeskLayout`                      |
| Content              | `ChapterText`, `ResultSnippet`    |
| Action               | `CopyLinkButton`                  |
| Repeated item        | `ResultRow`                       |
| Behaviour (stateful) | the part that owns state or context |

- Put state, effects and context only in the part that needs them. Add `"use client"` only when a part uses state, effects, context or browser events, and keep it as low in the tree as you can.
- Lists: map data into an item component. Key by a stable value from the data, such as a canonical verse key, never by the array index.
- Don't define components inside other components.
- Name parts by role, not looks: `ResultReference`, not `BoldBlueText`.

## Reusable Parts

For a part that callers will restyle or extend:

- Type its props as what it renders, such as `React.ComponentProps<"div">`.
- Merge classes with `cn("defaults…", className)` from `@/lib/utils`.
- Spread `...props` so `children`, `id`, `aria-*`, handlers and refs reach the element.
- Don't set spacing around neighbours; the parent owns it.
- If it has variants, define them with `cva`, as `src/components/ui/button.tsx` does.

Use the shadcn components in `src/components/ui/` for buttons and other primitives.

## Styling Across Parts

Set state on the parent with a `data-*` attribute and read it in children with Tailwind group selectors, instead of passing a styling prop through every level.

## Refactoring Workflow

1. List each job the JSX does.
2. Name one part per job and sketch the nesting before writing code.
3. Write the leaves first, then layout, then the root.
4. Keep the rendered DOM, classes and public props the same. Don't redesign while refactoring.
5. Update importers, then run the project's lint, typecheck and tests, and compare the screen in the browser.
