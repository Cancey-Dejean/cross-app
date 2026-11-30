---
name: keep-code-dry
description: Keep one source of truth for shared logic in Cross App. Use when writing, editing, refactoring, or reviewing code, especially when a helper, component, token rule, or configuration is repeated.
---

# Keep Code DRY

Search for an existing implementation before writing a new one. Search by behavior and API as well as by name. Reuse an existing owner when it already implements the same rule and fits the callers.

When two callers implement the same rule independently and would need the same future fix, move the rule to the narrowest shared module both can import. Migrate the matching callers in the same change. Prefer composition for UI and a named function for shared logic. Keep unrelated code separate when it only happens to look alike.

Production code under `src/` and `convex/` must not import from the design prototypes in `src/app/designs/`. Production builds leave those routes out. If the app needs logic that a prototype has, move it to a shared module.

Before handoff, inspect the diff and search again for copies of the rule you changed. Verify that the callers still produce the same results where behavior is meant to stay stable. Example of an existing owner to reuse:

- Class merging: use `cn` from `@/lib/utils`, which re-exports the `cn` package. Do not write another `clsx` + `twMerge` helper.
