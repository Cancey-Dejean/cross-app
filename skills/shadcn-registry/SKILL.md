---
name: shadcn-registry
description: Add or adapt installable items in this repo's Design System UI registry (@design-system-ui).
---

# Shadcn Registry

Use this skill for installable registry items in **this** repo: Design System UI (`@design-system-ui`). Docs live at https://ds-agent-react-docs.vercel.app. Local `AGENTS.md` and `README.md` override this file.

Follow this project's item layout, import paths, and the Button variant file. Do not copy names, APIs, or install paths from another registry.

## Workflow

1. Inspect the local repo instructions first.
2. Put published item source under `registry/items/**`. Do not put installable item source under `src/components/ui`; that folder is only for the docs app shell. The upstream shadcn CLI and MCP may add components only to `src/components/` for the docs site; never use them to create library components. All components for consuming applications live in `registry/items/**`, the consumable UI library.
3. For new items, scaffold before editing:

```sh
bun --bun ./scripts/new.ts --type registry:ui --name example-card --description "A compact card component."
```

Use `--target` for `registry:page`, `registry:file`, source-backed custom alias installs such as `@ui/ai/prompt-input.tsx`, and targeted `registry:item` files. Use `--file-extension` for `registry:file` and targeted `registry:item` files. Provide font flags for `registry:font` in noninteractive mode.

Consumers install items as `@design-system-ui/<name>` after adding this registry:

```json
{
  "registries": {
    "@design-system-ui": "https://ds-agent-react-docs.vercel.app/r/{name}.json"
  }
}
```

Install `styles` before components that depend on the design-system CSS.

## Type Map

| User intent               | Type                 | Folder                              |
| ------------------------- | -------------------- | ----------------------------------- |
| shadcn-style UI component | `registry:ui`        | `registry/items/components/<name>/` |
| non-UI component          | `registry:component` | `registry/items/components/<name>/` |
| composed UI pattern       | `registry:block`     | `registry/items/blocks/<name>/`     |
| React hook                | `registry:hook`      | `registry/items/hooks/<name>/`      |
| helper module             | `registry:lib`       | `registry/items/lib/<name>/`        |
| app page                  | `registry:page`      | `registry/items/pages/<name>/`      |
| explicit target file      | `registry:file`      | `registry/items/files/<name>/`      |
| style metadata            | `registry:style`     | `registry/items/styles/<name>/`     |
| theme metadata            | `registry:theme`     | `registry/items/themes/<name>/`     |
| font metadata             | `registry:font`      | `registry/items/fonts/<name>/`      |
| design system base        | `registry:base`      | `registry/items/bases/<name>/`      |
| universal item            | `registry:item`      | `registry/items/items/<name>/`      |

Use kebab-case folder and file names.

## Component File Naming

For new `registry:ui` and `registry:component` items, follow the Button source layout:

- `index.tsx`: the component source, such as `example-card/index.tsx`. Other items import the folder, such as `../example-card`.
- `types.ts`: shared prop and variant types when needed.
- `variants.ts`: all CVA definitions when the component uses CVA. Inside the item, import these helpers from `./types` and `./variants`.
- `_registry.mdx` and `_preview.tsx`: authoring files. The preview imports from `.`; stories and tests import from `..`.
- `stories/` and `tests/`: authoring files. Keep them out of the install list.

Source files are unprefixed, but they install under the component's name. List each file in `files` with a `target` in one install directory, `components/ui/<name>/`: `index.tsx` installs as `<name>.tsx`, `types.ts` as `<name>.types.ts`, and `variants.ts` as `<name>.variants.ts`. Published same-item imports are rewritten to those install names. Preserve existing install paths unless a migration is requested.

## `_registry.mdx`

Each item uses `_registry.mdx` for YAML frontmatter and optional public MDX Usage. Put interactive previews in sibling `_preview.tsx` files. Never list `_registry.mdx` or `_preview.tsx` in `files`.

Common frontmatter:

```yaml
---
name: example-card
type: registry:ui
title: Example Card
description: A compact card component.
---
```

Dependency fields:

- `registryDependencies`: upstream shadcn primitive names when the item needs them.
- `localRegistryDependencies`: other items in this registry, installed as `@design-system-ui/<name>`.
- `files`: required for hooks, libs, blocks, pages, target paths, and multi-file items. Use source paths relative to the item `_registry.mdx` file, for example `path: index.tsx` with `target: components/ui/example-card/example-card.tsx`. Components list `files` so the install target is explicit. Metadata-only style, theme, font, base, and universal items may omit it.

Do not add `registry/items/**` prefixes or `sourcePath` frontmatter. The catalog derives the source path from the item folder and authored `files[].path`.

Component usage imports follow the install target, not a flat `@/components/ui/<name>` path:

````mdx
```tsx
import { ExampleCard } from "@/components/ui/example-card/example-card";
```
````

Hooks import from `@/hooks/<name>`. Libs import from `@/lib/<name>`. When `files` lists an explicit target, follow that target. Button's published targets are the reference:

```yaml
files:
  - path: index.tsx
    type: registry:ui
    target: components/ui/button/button.tsx
  - path: types.ts
    type: registry:ui
    target: components/ui/button/button.types.ts
  - path: variants.ts
    type: registry:ui
    target: components/ui/button/button.variants.ts
```

Minimal preview:

```tsx
"use client";

import { ExampleCard } from "./example-card";

export function Preview() {
  return <ExampleCard />;
}
```

Keep previews client-safe: static data, local state, and events are fine; avoid network calls, auth, server functions, env reads, and app-only providers.

Storybook stories are authoring-only. **REQUIRED SUB-SKILL:** Use writing-story-files. Follow `registry/items/components/container/stories/`. Do not add `stories/` to `files`.

## Component Variants

If a component uses `cva` from `class-variance-authority`, put every `cva()` call in a colocated `variants.ts` file (`.ts`, not `.tsx`). Do not define CVA in the component `index.tsx`. Follow `registry/items/components/button/variants.ts` and the Component Variants section in `registry/docs/registry.mdx`.

Required shape: `{name}Base` via `cn()`, `{name}Config` with `variants`, `compoundVariants`, and `defaultVariants` plus `as const`, `{name}Cva`, key arrays for each axis stories iterate (`getVariantKeys(config.variants.<axis>)`, imported from `../../lib/variant-keys/variant-keys`, as `BUTTON_VARIANTS` does; list `variant-keys` under `localRegistryDependencies`), and `{name}Variants = {name}Cva`. Keep multiple CVA helpers for one item in the same variants file. Put `VariantProps` in `types.ts` when the item has named variant types, as Button does. List those files in `_registry.mdx` `files` and add `class-variance-authority` to `dependencies`.

## Adaptation Rules

- Extract only the reusable unit into the scaffolded item folder.
- Replace app data access with props, sample data, or small exported fixtures.
- Remove dependencies on app routing, auth, database clients, analytics, env vars, and server-only helpers unless the item intentionally installs those integrations.
- Preserve visual behavior unless the user asks for a redesign.
- Keep relative imports inside the item folder relative.
- Publish shared helpers as separate `registry:lib` items in this registry only when that improves install clarity.

## Verification

- Run `vp check --fix <touched-files>`.
- Run `bun --bun ./scripts/doctor.ts` after registry item changes when Bun is available.
- Update `registry/docs/changelog.mdx` for user-facing changes using the `update-changelog` skill.
- Run focused tests when catalog, JSON, source loading, or docs rendering changed.
- Run `vp build` before handoff when docs, routes, registry JSON, catalog loading, or source loading changed.
