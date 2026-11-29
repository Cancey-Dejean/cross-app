---
name: keep-code-dry
description: Keep one source of truth for shared logic in Design System UI. Use when writing, editing, refactoring, or reviewing code, especially when a helper, component, token rule, or configuration is repeated.
---

# Keep Code DRY

Search for an existing implementation before writing a new one. Search by behavior and API as well as by name. Reuse an existing owner when it already implements the same rule and fits the callers.

When two callers implement the same rule independently and would need the same future fix, move the rule to the narrowest shared module both can import. Migrate the matching callers in the same change. Prefer composition for UI and a named function for shared logic. Keep unrelated code separate when it only happens to look alike.

Published registry items must work in a consuming project. Put helpers shared between published items under `registry/items/lib/`, declare them in each caller's `localRegistryDependencies`, and verify the emitted imports resolve to files the registry installs. Code used only by the docs site can stay under `src/`.

Before handoff, inspect the diff and search again for copies of the rule you changed. Verify that the callers still produce the same results where behavior is meant to stay stable. Examples of existing owners to reuse:

- Class merging: use the `cn` npm package (imported as `"cn"` and listed under `dependencies`). The theme-aware version that knows sizes like `text-14` is the `theme-cn` item in `registry/items/lib/theme-cn/`. Do not write another `clsx` + `twMerge` helper.
- Variant option arrays: variant modules import the shared `getVariantKeys` utility from the `variant-keys` registry item (`registry/items/lib/variant-keys/`) and derive their option arrays from CVA configuration.
