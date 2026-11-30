# Cross App

Scripture-first Bible research: find passages, compare translations and follow cross-references. No generated answers.

Phase 2 (scripture) is in progress: the chapter reader and importer are built and tested with a small fixture. No full translation has been imported. Search is not built yet. See the [checklist](docs/checklist.md), the [plan](plan/bible-search-implementation-plan.md) and the [decision records](docs/decisions/README.md).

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

Convex indexes do not enforce uniqueness. Write tables only through the internal functions in `convex/`. Import only what the [source allowlist](docs/decisions/0005-source-allowlist.md) approves.

The reader is at `/bible/bsb/mark/7`. It shows only what has been imported into the deployment in `.env.local`. How approval and importing work is in [ADR 0008](docs/decisions/0008-ingestion-and-reader.md).

To check the import on a throwaway local backend, without touching your deployments:

```bash
pnpm convex:local-check
```

## Checks

| Command | What it runs |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Route types and TypeScript, for the app and `convex/` |
| `pnpm test` | Vitest, with an in-memory Convex mock |
| `pnpm test:e2e` | A throwaway local Convex backend with the fixture loaded twice, a production build, then Playwright and axe |

Before the first browser test run:

```bash
pnpm exec playwright install chromium webkit
```

CI runs all four on every pull request. A passing axe check does not show that a screen is accessible, and Playwright's WebKit is not Safari.

## Sources

License research is in [sources and limits](docs/sources-and-limits.md). The sample files used by the prototypes are described in [their notes](src/app/designs/_data/README.md).
