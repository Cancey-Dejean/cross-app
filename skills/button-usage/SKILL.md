---
name: button-usage
description: >-
  Decide which Button to use. Registry items under registry/items/** use this
  registry's button (registry/items/components/button/index.tsx); the docs site under
  src/** uses the shadcn/ui button in src/components/ui/button.tsx. Use when
  adding or editing any component, block, template, story, or preview that
  renders a button, when declaring button dependencies in _registry.mdx, when
  seeing @/components/ui/button or ui.shadcn.com/r/styles/*/button.json in a
  registry item, or when migrating an item off the shadcn button.
---

# Button Usage

This repo has two buttons. They are not interchangeable. Pick by **where the file lives**.

| Where you're working                                                  | Button to use                                                         | Import                                                                                     |
| --------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `registry/items/**` (components, blocks, templates, hooks, lib items) | **Registry button**: `registry/items/components/button/`              | Relative, such as `../button`; usage examples follow the install target in `_registry.mdx` |
| `src/**` (the docs site: routes, `src/components/docs/`, docs chrome) | **Docs button**: shadcn/ui's button in `src/components/ui/button.tsx` | `../ui/button` / `@/components/ui/button`                                                  |

- The **registry button** is the design system's button. It is what consumers install, so every published item that renders a button uses it.
- The **docs button** is shadcn/ui's button and only dresses the docs site. It is never published.
- Item previews (`_preview.tsx`) and stories (`stories/*.stories.tsx`) show the published item, so they use the registry button too.

## Rules For Registry Items

1. In item source, previews, and stories, import the registry button directory with a **relative** path, such as `../button` from a sibling component or `../../components/button` from a block. Publishing rewrites it to the install path. In usage examples, follow the published target in Button's `_registry.mdx`.
2. Declare it in `_registry.mdx` under `localRegistryDependencies`:

   ```yaml
   localRegistryDependencies:
     - button
   ```

3. Never import `@/components/ui/button` (no `/button` at the end) in an item. Inside this repo it resolves to the docs site's shadcn button, so the preview looks right while consumers get shadcn's button.
4. Never list `https://ui.shadcn.com/r/styles/<style>/button.json`, or `button` under `registryDependencies`, for an item. Both install shadcn's button into the consumer's project alongside ours.
5. For button styles on a non-button element, use the registry `buttonVariants` from `../button/variants` with registry variant and size names.
6. If the item needs a variant or size the registry button lacks, add it to `registry/items/components/button/variants.ts` (and its stories and `_registry.mdx` docs). Do not reach for shadcn's button.

## Rules For The Docs Site

1. Docs chrome in `src/**` imports `Button` and `buttonVariants` from `src/components/ui/button.tsx`.
2. Never import from `registry/items/components/button/` in docs chrome. Rendering a registry item (a preview or a gallery) is fine; building docs UI out of it is not.
3. Never publish or move `src/components/ui/button.tsx` into `registry/items/**`. `src/components/ui` is for the docs app shell only (see `AGENTS.md`).

## Registry Button API

From `registry/items/components/button/`:

- `variant`: `primary` (default), `outline`, `secondary`, `ghost`, `destructive`, `link`
- `size`: `xs` (h-6), `sm` (h-8), `md` (h-9, default), `lg` (h-10), `icon-xs` (size-6), `icon-sm` (size-8), `icon-md` (size-9), `icon-lg` (size-10)
- Types: `ButtonProps<"button">` from `../button/types` (use it instead of `React.ComponentProps<typeof Button>`; the Button is generic)
- `as`: render as another element or component, such as `as="a"` or a router `Link`
- `icon` (round, no padding), `fullWidth`, and `ButtonCTAGroup` for grouped calls to action

It is a plain polymorphic element, not a Base UI button. To use it as a Base UI part's trigger or close button, pass it through that part's `render` prop (`render={<Button variant="ghost" />}`); the Button itself has no `render` or `nativeButton` prop. If shadcn-era code passes `render` to a Button (`<InputGroupButton render={<ComboboxTrigger />} />`), flip it so the Base UI part renders the button: `<ComboboxTrigger render={<InputGroupButton />} />`.

## Migrating An Item Off The shadcn Button

1. Change the import to the registry button (rule 1 above).
2. In `_registry.mdx`, remove the `ui.shadcn.com/.../button.json` entry and add `button` to `localRegistryDependencies`.
3. Rename props. shadcn names on the left, closest registry match on the right:

   | shadcn                    | Registry                                                   |
   | ------------------------- | ---------------------------------------------------------- |
   | `variant="default"`       | `variant="primary"`                                        |
   | `variant="link"`          | `variant="link"`                                           |
   | `size="default"` (h-8)    | `size="md"` next to default-size buttons, else `size="sm"` |
   | `size="sm"` (h-7)         | `size="sm"`                                                |
   | `size="lg"` (h-9)         | `size="lg"` or `size="md"`                                 |
   | `size="xs"` (h-6)         | `size="xs"`                                                |
   | `size="icon"` (size-8)    | `size="icon-sm"`                                           |
   | `size="icon-xs"` (size-6) | `size="icon-xs"`                                           |
   | `size="icon-sm"` (size-7) | `size="icon-sm"`                                           |
   | `size="icon-lg"` (size-9) | `size="icon-md"`                                           |

   `outline`, `secondary`, `ghost` and `destructive` keep their names.

   Only rename props on a `Button` (or a wrapper that passes them to one). Other components, such as `AlertDialogContent` or `Item`, have their own `default` sizes and variants.

4. Replace `buttonVariants({ variant: "default" })` and other shadcn names in `cn()` calls the same way.
5. Check the item's stories in Storybook: the registry sizes and focus ring differ slightly from shadcn's.
6. Sync metadata with the `sync-registry-metadata` skill, then run `vp check --fix` on touched files and `bun --bun ./scripts/doctor.ts`. Run `vp build` before `vp test run src/lib/registry`: the published-imports test reads the generated catalog, which only picks up `_registry.mdx` changes after a build.
7. Add a changelog entry with the `update-changelog` skill: consumers who re-add the item get the registry button.

## Quick Check

Find items that still use shadcn's button:

```bash
git grep -nE 'from "@/components/ui/button"|ui\.shadcn\.com/r/styles/[a-z-]+/button\.json' -- registry/items
```

Anything this prints breaks the rule and should be migrated.
