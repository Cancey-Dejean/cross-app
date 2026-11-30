---
name: approving-design-examples
description: >-
  Use before implementing any new or changed UI design in this project. Use
  when designing, redesigning, building, restyling, or mocking up a screen,
  page, section, layout, flow, or component visual, including when the request
  jumps straight to implementation.
---

# Approving Design Examples

Every design that will be made in this project is researched with Mobbin, proposed as three examples, and shown on a working local preview route that the user can open and click through. Implementation starts only after the user approves one example from that route.

**Violating the letter of this gate is violating the spirit of this gate.**

## When to use

Use this for any design that needs to be made: new UI, a visual restyle, a page, a section, a flow, or a component's appearance.

Skip it only when:

- The change is not a design (copy, types, tests, data, or a bugfix with no visual change).
- The user explicitly waives this process in the current message.
- The user already approved an example in this conversation and is asking to implement that example.

## Gate

```
Mobbin research → load frontend-design → three examples → live /designs route → web-design-guidelines review → stop → user approves one → implement that example
```

Before approval, make changes only under `src/app/designs/` for the review route. Wait for approval before changing production routes, shared styles (`src/app/globals.css`), or shared components (`src/components/`).

Screens already approved are listed in `docs/design/review.md`.

## 1. Research with Mobbin

Use the Mobbin MCP server. Check each tool's live schema before calling it. If the server needs authentication, tell the user and wait.

| Design                    | Tool              |
| ------------------------- | ----------------- |
| One screen or component   | `search_screens`  |
| One website section       | `search_sections` |
| A multi-step user journey | `search_flows`    |

- `platform`: `web`, unless the user asked for a native mobile design. `search_sections` has no platform argument.
- `output_destination`: `code`.
- `task_intent`: one short English sentence, identical on every call for this task.
- One subject per query. Run another search for a second screen, section, or flow.
- `limit`: 5 or lower.
- Read the returned images. Do not describe a result from metadata alone.
- Cite every reference you use as a markdown link to its `mobbin_url`.
- If a result includes `ai_usage_notice`, show that markdown to the user unchanged, as its own block.

If a search is empty or off-target, change the query and search again. If Mobbin stays unavailable after auth, stop and say so. Do not invent the three examples from memory.

## 2. Create three examples

Before generating any examples, load and read the `frontend-design` skill from the agent's skill catalog. If the catalog does not list it, say so and ask how to continue.

Use `frontend-design` to give each example a deliberate visual direction. Define who it serves, what they need to do, the visual tone, and one distinctive design choice. Carry those choices into the visual prototype in step 3 through typography, color, composition, and motion where appropriate. Use the Mobbin references for proven interaction patterns and the project's existing components, tokens, and typography for visual fidelity.

Apply the skill's implementation guidance to the review route during step 3. Wait for approval before implementing the chosen design elsewhere in the project.

Describe three examples in the reply and render them on the review route. Mobbin screens are research, not the examples. Each example is an original direction grounded in those references.

Each example must differ in layout, hierarchy, or interaction. Three color or type variations of one layout count as one example.

### Example A — [name]

- **Direction:** one sentence.
- **Mobbin basis:** [pattern](mobbin_url), and the specific decision taken from it.
- **Structure:** regions, order, density, and primary action.
- **Interaction:** the main thing the user does.
- **Tradeoff:** what this option favors, and what it gives up.

Repeat for Example B and Example C.

## 3. Build a live review route

The user chooses from what they can see, not from text. Before asking for a choice, render all three examples as one visual prototype.

- **Where:** create a Next.js App Router page at `src/app/designs/<design-slug>/page.dev.tsx` that opens at `/designs/<design-slug>` under `pnpm dev`. `next.config.ts` treats `*.dev.tsx` as pages only in development, so production builds leave them out. Keep review routes out of public navigation and the sitemap. Read the Next.js guide in `node_modules/next/dist/docs/` first (see `AGENTS.md`).
- **Compare:** show A, B, and C on the same route with a clearly labeled way to switch between them. Give each selected example enough space to render at its intended size.
- **Fidelity:** import and render the actual components in `src/components/`. Read their source first and use the theme tokens, typography, and assets described in `docs/design/foundation.md`. Compose existing components before adding route-local markup. Keep any missing pieces local to the review route and identify them when sharing it.
- **Real size:** a page is a full-width, responsive page (about 1280–1440 px wide) that still works at phone width. A component is shown at its real size, in the states that matter (default, hover or focus, empty, error).
- **Clickable when interaction is the point:** if an example's difference is how something behaves (a menu, a stepper, a filter, a flow across screens), make it work in the prototype: real buttons and links, state that changes, links between screens.
- **Honest content:** bracketed placeholders like `[Product screenshot]` or `[Feature one]` for anything the user will supply. No lorem ipsum, invented stats, or copy pretending to be final.
- **Traceable:** note under each example which components it would use, so the prototype maps to the implementation.
- **Real scripture only:** never write or paraphrase scripture or cross-references. Use the sample files in `src/app/designs/_data/` and keep their source notes.

### Review the prototype before sharing

Load and read `web-design-guidelines` from the agent's skill catalog. If the catalog does not list it, say so and ask how to continue.

Follow the skill's instructions to fetch the latest guidelines for each review. Review the route files and all three rendered examples. Start the dev server, open the route in a browser, and verify that each example can be selected and that its key interactions work. Check desktop and phone widths. Use the project's Safari MCP skill for Safari or WebKit verification. Fix findings within the review route and recheck the affected examples before sharing. Report any remaining findings or review limitations.

Then reply with the working local route URL, a one-line summary of each example, and anything the review route can't show. End by asking which example to implement, or what to change. Then stop.

When the user asks for changes, update the same prototype (same link), repeat the review, then stop again.

## 4. Approval

Approval names one example, or names the parts of examples to combine, after the user has seen the prototype.

These are not approval:

- Silence, or a later message about something else.
- "Looks good" with no example named.
- Choosing the option yourself.
- A choice made from text descriptions before the prototype was shown.
- Creating the review route so the user can compare the examples.

## 5. Implement

Implement only the approved example, using this project's components and styling. Leave the other examples out unless the user named those parts. Match what the user approved in the prototype; if something has to differ, say what and why.

## Red flags

Stop if you are about to:

- Edit production or shared source before an example is approved.
- Skip Mobbin because the pattern feels familiar.
- Generate examples or a prototype before loading `frontend-design`.
- Share a prototype before reviewing it with `web-design-guidelines`.
- Present three Mobbin screenshots as the three examples.
- Offer one layout plus two minor variants.
- Ask the user to choose from text sketches or ASCII layouts alone.
- Put review files outside `src/app/designs/` or expose them in production.
- Prototype with a generic look instead of this project's styling.
- Research and code in the same step.

## Rationalizations

| Excuse                          | Reality                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| "The user said to build it"     | Building starts after they pick an example.                    |
| "I already know this pattern"   | Mobbin research still comes first.                             |
| "The text description is clear" | The user chooses from a visual prototype.                      |
| "An image is enough"            | The user approves a working route built with project components. |
| "A rough sketch is enough"      | The prototype uses the project's real styling and sizes.       |
| "Three themes is three options" | Examples differ in structure or interaction.                   |
| "I'll research while coding"    | Research comes before the review route. Approval comes before implementation. |
| "They liked the direction"      | Approval names an example.                                     |
