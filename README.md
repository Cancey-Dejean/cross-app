# Cross App

Scripture-first Bible research: find passages, compare translations and follow cross-references. No generated answers.

**Status:** Phases 1 to 5 and 7 are built, Phase 6 is built but not yet imported in full, and Phase 8 (production) is under way. The search, the reader, the comparison, related passages, the graph explorer and the admin dashboard work on the development deployment. Production runs at <https://cross-app-tawny.vercel.app> without scripture yet: the import waits for the owner (storage, [runbook](docs/runbook.md#first-production-setup-p81) step 6). Search runs keyword only until an embedding model is activated. See the [checklist](docs/checklist.md) and the [plan](plan/bible-search-implementation-plan.md).

| Page | Address |
|---|---|
| Search | `/` and `/search?q=…` |
| Chapter reader | `/bible/bsb/mark/7#verse-19` |
| Comparison | `/compare/mark/7?verses=14-18&translations=bsb,web` |
| Cross-reference graph | `/explore/MRK.7.19` |
| Embeddings dashboard (administrators) | `/admin/embeddings` |
| Approved design prototypes (development only) | `/designs` |

## Documents

- [Operations runbook](docs/runbook.md): settings and secrets, deploying, routine checks, incidents, imports, embeddings, backups
- [Privacy](docs/privacy.md): what is processed, where, and for how long
- [Licensing](docs/licensing.md): what each source allows and requires
- [Decision records](docs/decisions/README.md), [sources and limits](docs/sources-and-limits.md), [search evaluation](docs/search-evaluation.md), [design review](docs/design/review.md)

## Setup

Needs Node.js 24 or newer (`.nvmrc`) and pnpm (the version in `packageManager`).

```bash
pnpm install
```

```bash
pnpm convex:dev
```

On first run the Convex CLI asks whether to sign in or run locally without an account, and writes `.env.local`. A local deployment keeps its data in `.convex/` and runs only while the command runs. Leave it running, and in another terminal:

```bash
pnpm dev
```

The app runs at http://localhost:3000. If development styles look out of date, stop the server and delete `.next/dev`.

### Settings

[`.env.example`](.env.example) lists every variable; the [runbook](docs/runbook.md#settings-and-secrets) says where each is set. Search needs one more step: the same gateway secret in `.env.local` and on the Convex deployment.

```bash
openssl rand -hex 32
```

```bash
npx convex env set SEARCH_GATEWAY_SECRET <that value>
```

Then add `SEARCH_GATEWAY_SECRET=<that value>` to `.env.local` and restart `pnpm dev`. Without it, search says "Search didn’t finish".

- **Scripture:** a new deployment is empty. Approve and import a translation as in the [runbook](docs/runbook.md#importing-scripture); a few books are enough for development.
- **Search by meaning** needs `OPENAI_API_KEY` on the Convex deployment and an active model ([runbook](docs/runbook.md#embeddings)). Both cost money; without them search runs keyword only.
- **Admin pages** need Clerk ([ADR 0014](docs/decisions/0014-admin-access.md#setting-it-up-owner)). Without its keys they say sign-in is not set up.

### Rules for the data

- Convex indexes do not enforce uniqueness. Write tables only through the internal functions in `convex/`.
- Import only what the [source allowlist](docs/decisions/0005-source-allowlist.md) approves.
- Commit the generated files in `convex/_generated/`.

## Checks

| Command | What it runs |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Route types and TypeScript, for the app and `convex/` |
| `pnpm test` | Vitest, with an in-memory Convex mock |
| `pnpm test:e2e` | A throwaway local Convex backend with the fixtures loaded twice, a production build, then Playwright and axe in Chromium (wide and 375 pixels) and WebKit |
| `pnpm test:recovery` | Exports a throwaway backend, empties two tables, restores it and compares every row |
| `pnpm convex:local-check` | Loads the fixtures into a throwaway local backend twice and checks the second load changes nothing |

Before the first browser test run:

```bash
pnpm exec playwright install chromium webkit
```

None of these reach a cloud deployment, OpenAI or the Free Use Bible API. CI runs all but the last on every pull request. A passing axe check does not show that a screen is accessible, and Playwright's WebKit is not Safari.

## Sources

BSB and WEB text, and OpenBible.info cross-references, through the Free Use Bible API. What each allows and requires is in [licensing](docs/licensing.md). The sample files used by the prototypes are described in [their notes](src/app/designs/_data/README.md).
