---
name: single-responsibility-components
description: >-
  Break a registry component or block into single-responsibility parts, one
  element per function, the way card is built. Use when asked
  to "make this a single responsibility component", split, decompose, refactor
  or componentize a component or block, when a function renders a deep JSX tree
  with several jobs (layout, text, media, actions, state), or when writing a new
  component or block under registry/items/**.
---

# Single-Responsibility Components

Every registry component or block is a set of small parts. **Each part renders one element and does one job.** You build the full UI by putting parts inside each other, not by adding more JSX to one function.

Reference files:

- `registry/items/components/card/card.tsx`: a component. Every part is exported and the consumer puts them together.
- `registry/items/blocks/announcement-bar/announcement-bar.tsx`: a block with a ready-made default export (`AnnouncementBar`) plus a named part (`AnnouncementBarSlider`). `_preview.tsx` and the stories show how they fit together.
- `registry/items/blocks/hero/hero-01/index.tsx`: a ready-made block (`Hero01`) that still renders one deep JSX tree. Use it as a "before" when practising the refactoring workflow below.

Part names below such as `Hero`, `SignIn` and `Pricing` are illustrative; this repo has no items with those names.

## The Part Contract

Write every part in this shape:

```tsx
function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("grid auto-rows-min items-start gap-1 px-4", className)}
      {...props}
    />
  );
}
```

1. **One element.** The function returns one DOM element or one wrapped primitive. If you need a second wrapper `div`, make it a second part.
2. **Typed by what it renders.** Props are `React.ComponentProps<"tag">` for a DOM element or `React.ComponentProps<typeof Primitive>` for a registry primitive. Add only the props this part needs, such as `size` on `Card`.
3. **`data-slot` on the element.** Use the part's kebab-case name: `CardHeader` → `card-header`, `SignInFormColumn` → `sign-in-form-column`. Put it on the same element that gets `className`.
4. **Merge classes.** Write `className={cn("defaults…", className)}` with `cn` from `"cn"` (as `card.tsx` does), or from `../../lib/theme-cn/theme-cn` where the item already uses theme sizes like `text-14`. Never write a bare `className="…"` that ignores what the caller passes.
5. **Spread `...props` last.** That way `children`, `id`, `aria-*`, event handlers and refs (React 19) all reach the element. Never drop props.
6. **Defaults are parameters.** For example, `function HeroTitle({ size = "2xl", ...props })`. Callers can override them.
7. **No layout decisions about its neighbours.** A title does not set the gap to the description below it; the parent part (`HeroContent`) owns that spacing.

## What Gets Its Own Part

Split wherever the **job** changes, not wherever you happen to see a `div`:

| Job                   | Example parts                                         | Typically wraps                                      |
| --------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Root / landmark       | `Card`, `AnnouncementBar`, `SignInRoot`               | `section`, `div`, `header`, `form`                   |
| Layout                | `HeroGrid`, `HeroColumn`, `SignInFormStack`          | `div` with grid or flex                              |
| Surface / group       | `CardHeader`, `CardContent`, `CardFooter`             | `div`                                                |
| Text                  | `CardTitle`, `HeroDescription`                        | registry `Heading` / `Text`                          |
| Media                 | `HeroMedia`, `HeroImage`, `SignInBrandVideo`          | `img`, `video`, `svg`                                |
| Action                | `CardAction`, `HeroPrimaryButton`                     | registry `Button`, `LinkText`                        |
| Field                 | `SignUpNameField`                                     | a label + input pair from `field`, `input`, `label`  |
| Repeated item         | `PricingFeature`                                      | one row of a list; the list maps data into it        |
| Behaviour (stateful)  | `AnnouncementBarSlider`                               | the part that owns state or context                  |

- Text uses the registry `Heading` and `Text` components (`Heading` is the default export of `../../components/heading/heading`, `Text` a named export of `../../components/text/text`; from a block nested one level deeper add another `../`, as `hero-01` does), not raw `h1`/`p` with typography classes. Actions use the registry `Button` (see the `button-usage` skill).
- Put state, effects and context only in the part that needs them, usually the root. Other parts read context; they don't take a dozen props passed down through each level. Add `"use client"` only when a part uses state, effects, context or browser events.
- Lists: keep the data in a module-level constant (or `<name>.data.ts`), map it in a list part, and render each entry with an item part. Key by a stable value from the data, never by the array index.
- Variant styling: if a part has variants, put the `cva` config in the item's `variants.ts` (see `components/button/variants.ts`, or `blocks/announcement-bar/announcement-bar.variants.ts` for a block). New components use `index.tsx` and add `types.ts` or `variants.ts` when needed. See Component File Naming in the [registry authoring skill](../shadcn-registry/SKILL.md).

## Styling Across Parts Without Prop Drilling

Let parts react to each other with data attributes and Tailwind group selectors, the way `card/card.tsx` does:

- Set state on the root: `data-size={size}` and `className="group/card …"`.
- Read it in children: `group-data-[size=sm]/card:px-3`.
- Let a parent react to which children it has: `has-data-[slot=card-footer]:pb-0`, `has-data-[slot=card-action]:grid-cols-[1fr_auto]`.

Don't pass `size` or `variant` down through every part.

## Naming

- Name the root after the component (`Card`, `AnnouncementBar`, `Hero01`). Prefix every other part with the root's name (`CardHeader`, `AnnouncementBarSlider`). Use one prefix for the whole file; don't mix `Hero01Grid` with `HeroGrid`.
- Name parts by role, not looks: `CardDescription`, not `CardGrayText`; `SignInBrandPanel`, not `SignInLeftDiv`.
- Write one `function` declaration per part and no anonymous components. Don't define components inside other components.

## Exports: Components vs Blocks

Pick the export style by item type, and **keep the item's existing public API when refactoring**:

- **Components** (`registry/items/components/**`): export every part as a named export, in one `export { … }` list at the bottom with the root first, as in `card/card.tsx`. Consumers compose the parts themselves.
- **Blocks** have two styles:
  - **Composable block**: export the parts by name. `_preview.tsx` and the `_registry.mdx` usage example show the full composition.
  - **Ready-made block**, like `hero-01`: keep the parts unexported in the same file and `export default` one function that assembles them. `announcement-bar` mixes both: a default export plus the named `AnnouncementBarSlider` part that stories import. Every part still follows the part contract, so editing one never means hunting through a 200-line return.
- If the block already has a default export or props that callers use (`AnnouncementBar({ theme, className, ...props })`), keep that signature. Build it from the new parts and pass its props to the parts that use them.

## Refactoring Workflow

1. Read the file and list each job its JSX does: root, layout regions, text, media, actions, fields, repeated items, state.
2. Name one part per job using the naming rules, then sketch the nesting from root to leaves before writing code.
3. Write the parts **leaves first** (text, media, actions), then layout, then the root, following the part contract. Move content defaults (copy strings, image URLs) into the leaf parts' default props or module constants.
4. Replace the old JSX with the composition of parts. The rendered DOM and classes should match the original, apart from the added `data-slot` attributes and any wrappers you merged. Don't redesign while refactoring.
5. Keep or define the exports (see above).
6. Update everything that shows the item:
   - `_preview.tsx` and the `_registry.mdx` usage example for composable items. Follow `sync-registry-metadata`, including new npm or local dependencies.
   - Stories under `stories/`, which must still import from the item.
   - Other items that import it (`grep -r "<folder>/<file>" registry/items`).
7. Verify:
   - `vp fmt <abs path>`, then `vp check <file>`. Fix unused props by passing `className` and `...props` through, never by deleting the parameters.
   - `bun --bun ./scripts/doctor.ts`.
   - `vp test run src/lib/registry/published-imports.test.ts -t "<name>"`.
   - Open the item's docs page and story and compare them with the original.

## Checklist

- [ ] Each function returns one element or primitive, and does one job.
- [ ] Every part has `({ className, ...props }: React.ComponentProps<…>)`, `data-slot`, `cn(defaults, className)` and `{...props}` last.
- [ ] `data-slot` and `className` are on the same element.
- [ ] Text uses `Heading`/`Text`, and actions use the registry `Button`.
- [ ] State lives in one part; nothing is passed down through several levels.
- [ ] Lists map data into an item part with stable keys.
- [ ] One name prefix per file; parts are named by role.
- [ ] The public API is preserved; components export every part; ready-made blocks keep their default export.
- [ ] Preview, usage example, stories and importers are updated, and checks pass.

## Before / After

Before, one function does layout, text, media and action:

```tsx
export default function Promo({ title = "Ship faster" }: { title?: string }) {
  return (
    <section className="grid gap-8 lg:grid-cols-2">
      <img className="rounded-xl object-cover" src="/promo.jpg" alt="" />
      <div className="flex flex-col gap-3">
        <h2 className="text-3xl font-semibold">{title}</h2>
        <p className="text-muted-foreground">Everything you need in one place.</p>
        <a className="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-4" href="/start">
          Get started
        </a>
      </div>
    </section>
  );
}
```

After, one part per job. It is still a ready-made block, so the default export and its `title` prop stay:

```tsx
function PromoRoot({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      data-slot="promo"
      className={cn("grid gap-8 lg:grid-cols-2", className)}
      {...props}
    />
  );
}

function PromoImage({ className, alt = "", ...props }: React.ComponentProps<"img">) {
  return (
    <img
      data-slot="promo-image"
      className={cn("rounded-xl object-cover", className)}
      alt={alt}
      {...props}
    />
  );
}

function PromoContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div data-slot="promo-content" className={cn("flex flex-col gap-3", className)} {...props} />
  );
}

function PromoTitle({ size = "lg", ...props }: React.ComponentProps<typeof Heading>) {
  return <Heading data-slot="promo-title" level="h2" size={size} {...props} />;
}

function PromoDescription(props: React.ComponentProps<typeof Text>) {
  return <Text data-slot="promo-description" tone="muted" {...props} />;
}

function PromoAction({ className, ...props }: ButtonProps<"a">) {
  return <Button data-slot="promo-action" as="a" className={cn("mt-4", className)} {...props} />;
}

export default function Promo({ title = "Ship faster" }: { title?: string }) {
  return (
    <PromoRoot>
      <PromoImage src="/promo.jpg" />
      <PromoContent>
        <PromoTitle>{title}</PromoTitle>
        <PromoDescription>Everything you need in one place.</PromoDescription>
        <PromoAction href="/start">Get started</PromoAction>
      </PromoContent>
    </PromoRoot>
  );
}
```
