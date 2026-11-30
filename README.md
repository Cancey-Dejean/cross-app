# Cross App

Scripture-first Bible research: find passages, compare translations and follow cross-references. No generated answers.

Phase 1 (foundation) is in progress. Search and reading are not built yet. See the [checklist](docs/checklist.md), the [plan](plan/bible-search-implementation-plan.md) and the [decision records](docs/decisions/README.md).

## Setup

Needs Node.js 24 or newer and pnpm (the version in `packageManager`).

```bash
pnpm install
```

```bash
pnpm dev
```

The app runs at http://localhost:3000. The approved design prototypes are at `/designs` in development only.

If development styles look out of date, stop the server and delete `.next/dev`.

## Convex

```bash
pnpm convex:dev
```

On first run the Convex CLI asks whether to sign in or run locally without an account, and writes `.env.local`. [`.env.example`](.env.example) lists the variables. A local deployment keeps its data in `.convex/` and runs only while the command runs. Commit the generated files in `convex/_generated/`.

Convex indexes do not enforce uniqueness. Write tables only through the internal upserts in `convex/`. Do not import scripture until the [source allowlist](docs/decisions/0005-source-allowlist.md) approves it.

## Checks

| Command | What it runs |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Route types and TypeScript, for the app and `convex/` |
| `pnpm test` | Vitest, with an in-memory Convex mock |
| `pnpm test:e2e` | A production build, then Playwright and axe |

Before the first browser test run:

```bash
pnpm exec playwright install chromium webkit
```

CI runs all four on every pull request. A passing axe check does not show that a screen is accessible, and Playwright's WebKit is not Safari.

## Sources

License research is in [sources and limits](docs/sources-and-limits.md). The sample files used by the prototypes are described in [their notes](src/app/designs/_data/README.md).
