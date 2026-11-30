---
name: designer-friendly-ui
description: >-
  Build or recreate UI so designers can maintain it, and match a live site or
  reference pixel for pixel. Use when building a section, component or block
  from a live website, screenshot or recording; when writing UI that
  designers will edit (copy, colors, timings, states); when porting
  measurements, breakpoints or animations from a reference; or when the user
  says something "looks off", "doesn't match" or "is a few pixels wrong".
---

# Designer-Friendly UI

The people who maintain this UI may be designers, not programmers. Write every file so a designer can open it, find the thing they see on screen, and change it safely. When the UI recreates a live site or reference, every value comes from that source.

Related skills: `single-responsibility-components` (how parts are split), `writing-story-files` (stories), `button-usage` (buttons), `safari-mcp` (Safari/WebKit checks).

## Design Workflow

Do not invoke or apply `approving-design-examples` when using this skill. Do not require Mobbin research, three alternative designs, a `/designs` review route, or approval of an example before implementation. When the user supplies a reference site, screenshot, or recording, implement that reference directly using the inspection and comparison workflow below. Ask for clarification only when information needed to implement the requested UI is missing.

## Toolchain: Vite+

The project uses Vite+, a unified toolchain on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt and Vite Task, run through one CLI called `vp`. Vite+ is not the same as Vite: it calls Vite through `vp dev` and `vp build`. Docs are local at `node_modules/vite-plus/docs` and online at https://viteplus.dev/guide/. Run `vp help`, or `vp <command> --help` for a single command.

- **Built-ins vs scripts.** `vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts can't override built-ins, so `vp dev` and `vp run dev` may differ. Check `package.json` and `vite.config.ts` first, and use `vp run <name>` when the project defines that script or task.
- **Versions.** `vp toolchain` shows the active tools and how they relate; add a tool name to narrow it (`vp toolchain vite`). `vp why <package>` explains why a package is installed.
- **Dependencies.** `vp install` installs, `vp add <pkg>` adds a package, `vp remove <pkg>` removes one.
- **Dev servers and Storybook.** Start them through the project's launch configuration (`.claude/launch.json`) rather than guessing a command.

Checklist:

- [ ] Run `vp install` after pulling changes and before starting work.
- [ ] Run `vp check` (format, lint, type check) and `vp test` on what you changed. Scope them to files or folders: `vp check path/to/file.tsx`, `vp test run path/to/file.test.ts`.
- [ ] Look for `vite.config.ts` tasks or `package.json` scripts needed for validation and run them with `vp run <name>`.
- [ ] If setup, runtime or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

## How To Build

- **React and TypeScript.** Every section or component is a React function component in TypeScript.
- **Tailwind v4 for all styling.** Use utility classes, merged with `cn()` (import it from `"cn"` in registry items). Reach for the component's own CSS file (below) only for what utilities can't express, and don't use `style` objects for styling.
- **Exact values when matching a reference.** Write the measured value as an arbitrary value, such as `h-[44px]`, `tracking-[-0.01em]`, `duration-[240ms]` or `ease-[cubic-bezier(0.4,0,0.6,1)]`. Never round to the nearest Tailwind token. When you build a design-system component with no reference, use the theme's tokens instead (`text-14`, `rounded-md`, `bg-primary`).
- **Component-specific styles go in the component's own CSS file**, never in the global stylesheet. Keep the global stylesheet for the shared theme only.
  - Create a colocated `<name>.css` next to the component, import it from the component (`import "./<name>.css";`), and list it in `_registry.mdx` `files` with its own target beside the component, such as `target: components/ui/<name>/<name>.css` (the same layout as Button's `files`). No item in this repo has a component CSS file yet, so check the emitted import with `vp test run src/lib/registry/published-imports.test.ts -t "<name>"` and a fresh install. The shared theme stylesheet is `registry/items/files/styles/theme.css`.
  - Put what Tailwind can't express there as plain CSS: `@keyframes` (used with `animate-[shine_3s_linear_infinite]`), the component's color variables, and rare selectors utilities can't reach.
  - Prefix every class, variable and keyframe with the component name (`--nav-panel`, `@keyframes nav-dropdown-open`) so it can't clash with other components.
  - Don't use `@theme`, `@utility` or `@custom-variant` in a component CSS file. They only work in the main Tailwind stylesheet.
- **Runtime values**, such as a measured height, go in a CSS variable through `style` and are read with `h-(--dropdown-height)`.

Use the project's existing file structure and naming for components and blocks (see Component File Naming in the `shadcn-registry` skill and `single-responsibility-components`).

### Designer-Friendly Code

- **One visible thing per part.** Name each part after what a designer sees, not how it works: `NavDropdown`, `NavDropdownColumn`, `NavMenuButton`.
- **Behaviour stays out of the parts.** State and timing live in a hook and reach the parts through props or context. Parts only decide how things look in each state.
- **Looks go in `cva` variants.** Follow the shape in `components/button/variants.ts` and the Component Variants section of `registry/docs/registry.mdx`: a base for the normal look, and one named variant per state (`open`, `menuOpen`, `size`, `frosted`) with what changes. The part only calls it: `className={cn(dropdownVariants({ open, switching }), className)}`. Keep class strings and `isOpen && "…"` conditions out of the JSX.
- **Order variants from general to specific.** When two states can be on together, `cn()` keeps the later class, so list them in the order they should win (for example `closing`, then `open`, then `switching`).
- **Prefer passing state into a piece's variants** over nested selectors like `group-data-[open]/item:`. When a component already shares state through a `data-*` attribute on its root (the pattern in `single-responsibility-components`), keep those group selectors inside the variants file, not in the JSX.
- **Breakpoints as words.** Use the theme's named breakpoints (`md:`, `lg:`, `max-lg:`) instead of scattering `max-[833px]:` through the markup. When a reference needs a breakpoint the theme lacks, add one shared `--breakpoint-<name>` line to `@theme` (for example `--breakpoint-desktop: 834px` gives `desktop:` and `max-desktop:`). Breakpoints are the one thing that must live in the theme, because Tailwind only reads them there.
- **Comment each group of classes** in one plain sentence that says what it does on screen, for example `// Grows from the bar to the full dropdown height`.
- **Colors are named variables, never raw values in the markup.** Use the shared theme tokens (`bg-primary`, `text-muted-foreground`) when one fits. For a color only this component uses, define it in the component's `<name>.css`, with the light value under `:root` and the dark value under `.dark`, and read it with Tailwind's variable syntax: `bg-(--nav-panel)`, `text-(--nav-text-muted)`. Changing a color becomes a one-line edit, and dark mode works without `dark:` classes. If a `theme` prop forces light or dark, set a `data-<name>-theme` attribute and match it in the same CSS file.
- **Timings a designer may tweak go at the top of the hook** as named constants, with the source in a comment: `const HOVER_DELAY_MS = 120; // live site: 120ms hover intent`.
- **No clever abstractions.** Prefer a little repetition over a helper someone has to look up. Give every prop a one-line JSDoc comment.
- **Stories document every state.** Follow `writing-story-files`: a `meta` with `args`, `argTypes` described in plain words, `tags: ["autodocs"]`, and one story per state or variant a designer would want to check (Default, Dark, Mobile, Open).

## Keep Reference Assets Local

Download the images, videos, and font files used by the implementation into this project's `public/` directory. The finished UI must load these resources locally rather than hotlinking the reference site's CDN or importing a remote font stylesheet.

- **Reuse files first.** Search `public/` for an existing copy and reuse its path. Keep shared fonts in one place rather than downloading a copy for every component.
- **Find the original sources.** Inspect `src`, `currentSrc`, `srcset`, `<source>`, video posters, CSS background and mask URLs, `@font-face`, and network requests. Download the underlying files; a remote URL, browser cache entry, or `blob:` URL is not a local asset. Screenshots and recordings used for comparison do not replace the original artwork.
- **Download the responsive variants.** Keep every composition, density, format, theme variant, poster, and start/end or static fallback frame that the implementation uses. Inspect mobile, tablet, and desktop sources; do not assume the file loaded at one width works at all widths. Preserve the original media's aspect ratio, transparency, and encoding unless a conversion is required and verified against the reference.
- **Use clear public paths.** Follow existing naming when present. For new assets, use `public/images/<component-name>/`, `public/videos/<component-name>/`, and `public/fonts/<font-family>/`, with descriptive filenames that distinguish variants, weights, and styles. Browser URLs omit `public`: `/images/<component-name>/hero-small.jpg`, for example.
- **Wire every reference locally.** Update component props, shared asset data, previews, stories, `srcset` and `<source>` entries, posters, CSS backgrounds/masks, and font declarations to use local paths. Register downloaded fonts with local `@font-face` sources and the correct family, weight, and style, reusing the existing shared font stylesheet where appropriate. Keep origin URLs in source comments or existing documentation for traceability, not as runtime asset dependencies.
- **Verify the actual files.** Check successful downloads contain valid image, video, or font data rather than an HTML error page. Confirm image dimensions, video dimensions/duration/playback, and the loaded font face and weight. Check the local page's network requests at the supported widths: the implemented section's media and fonts must resolve locally without failed requests or CDN fallbacks.
- **Document registry media separately.** Registry JSON publishes source text, not binary assets. Keep media in `public/`, document which public files consumers must copy and their expected paths in `_registry.mdx`, and keep previews and stories using the same local asset definitions.

If an original file cannot be downloaded, report the specific missing resource and its effect on fidelity. Continue the unaffected work; do not silently substitute a different asset or leave a remote dependency while claiming the resources are local.

## How To Match A Live Site

Every value comes from the live site or the reference you were given. Never use a value from memory or from how similar sites usually work.

1. **Read the source first.** Before building a section, open the live site in the browser and read its CSS and JS for that section:
   - breakpoints (media queries), sizes (px, vw, `clamp()`), spacing, colors, fonts, z-order
   - every animation: trigger start and end, pin, scrub, duration, delay, easing, stagger, and what it animates from and to

   Copy the values, never the code.

2. **Download the assets before wiring the UI.** Follow [Keep Reference Assets Local](#keep-reference-assets-local), including responsive media and the font weights used by the section.
3. **Fill gaps with computed values.** Where the source is unclear (values set by JS, minified timelines), read `getComputedStyle` and `getBoundingClientRect` on the live page at 375, 768, 1440 and 1920px wide.
4. **Use recordings and screenshots** you were given to confirm the order, timing and feel of the motion. They are references only and never ship.
5. **Build, then compare side by side** with the live site at the same widths and scroll positions, in the dev server and in Storybook.

If the live page looks different from the references (an age gate, missing video, content blocked for automated browsers), say so instead of trusting what you see.

## When The User Says Something Is Off

Switch to careful mode for that one thing:

1. Measure the element on both sites with `getComputedStyle` and bounding boxes, at every width where it could differ. For animations, also measure at several scroll positions through the trigger range.
2. Find the real source value. Never nudge by eye.
3. If a script helps, make it reusable: it takes a URL, a viewport width and selectors. Keep it in the project's scripts folder, and write its output and temporary files to a git-ignored folder (add the folder to `.gitignore` if it isn't there).
4. Fix it, re-measure, and report the before and after numbers.
5. If the cause is a general lesson, add it to Findings below so it doesn't happen again.

If the difference only shows in Safari or WebKit, verify with the `safari-mcp` skill instead of Chromium.

## Findings

General causes of past mismatches. Add one line per new finding, and keep site-specific notes out of this list.

- **Reset selectors outranking component classes.** `.x ul { margin: 0; padding: 0 }` beats `.x-list { margin: 0 -8px }` (specificity 0,1,1 > 0,1,0), so list offsets silently vanish. Write element resets as `:where(.x) :where(ul, li, h2)`.
- **Source order in the live CSS decides ties.** A later rule with the same specificity wins, so a base `line-height: 1` declared after a breakpoint block applies at every width. Read which rule actually wins in the cascade, not the first rule you find.
- **Keep the live positioning chain.** If the live wrapper is `position: static`, an absolutely positioned flyout with `left: 0; right: 0` spans its nearest positioned ancestor. Adding `position: relative` to a wrapper silently shrinks it.
- **Text drawn as images.** Some sites render labels as SVG or image glyphs and visually hide the real text. Rendering real text with the same font spec can differ by a pixel or two in width; note it rather than chasing it.
- **Fonts you can't download.** Report the missing original font before using an available local or system fallback. Identify the fallback explicitly so an approximate font match is not mistaken for a locally hosted copy of the reference font.
- **Tailwind v4 `translate-*`, `scale-*` and `rotate-*` set the individual `translate`, `scale` and `rotate` properties, not `transform`.** When porting a live `transition: transform …`, use `transition-transform` (which covers them in v4) or list `translate`/`scale`/`rotate` in an arbitrary transition, or the motion snaps instead of animating.
- **Inherited host styles.** A host page can set `font-variant-numeric`, `overflow-wrap` or letter spacing on `body`, which changes text widths inside the component. Reset what the reference doesn't set on the component root.
