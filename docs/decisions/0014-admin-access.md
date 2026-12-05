# 0014: Admin access and the embeddings dashboard

Status: Proposed for P7.4 ([issue 48](https://github.com/Cancey-Dejean/cross-app/issues/48)), 2026-12-05; actions added in P7.5, the same day. The issue asks for a protected `/admin/embeddings` page that shows status, coverage and failures, where "only authorized administrators can run actions". It is the optional dashboard of plan section 10, after [ADR 0013](0013-embedding-migration.md).

## Owner's choices (2026-12-05)

- **Sign-in:** Clerk, with an allowlist of administrators on the Convex deployment.
- **Scope:** read-only first. The dashboard shows models, jobs, failures and coverage. It cannot start, resume, validate, activate, roll back, retire or clean up; those stay internal functions run from the command line (ADR 0013).
- **Actions (P7.5, 2026-12-05):** the owner chose to add them next, each behind a confirmation ([Actions](#actions-p75)).
- **Design:** built on the Study Desk foundation ([ADR 0006](0006-ui-foundation.md)), with shadcn's `sidebar-02` block for the layout.

## Who is an administrator

- A signed-in Clerk user whose user ID (`identity.subject`, for example `user_2a…`) is in `ADMIN_USER_IDS` on the Convex deployment, separated by commas (`convex/lib/admin.ts`). The list lives only on the deployment.
- **Convex decides, not the page.** Every admin function checks the caller itself: `adminEmbeddings:overview` answers `signed-out` or `forbidden` without any data, and `adminEmbeddings:coverage` throws a `ConvexError` with the same code. A browser that skips the page, or calls Convex directly, gets the same answer.
- The proxy (`src/proxy.ts`) sends signed-out visitors of an admin page to `/admin/sign-in`, with `auth.protect()`. That is a convenience, not the protection: the proxy cannot see the allowlist.
- Clerk's sign-in and sign-up forms are at `/admin/sign-in` and `/admin/sign-up`, which the proxy leaves open. Each is inside `Suspense`, because the form reads the address at request time and Cache Components would otherwise fail the build. The addresses are in code (`src/components/admin/admin-routes.ts`), for the proxy and `ClerkProvider`, so no environment can disagree; a successful sign-in returns to `/admin/embeddings`. Anyone can create an account there, which gives them nothing: only the allowlist does.
- A signed-in user who is not on the list sees "Not an administrator" and their own user ID, so the owner can add it.
- Roles in Clerk (organizations or metadata) were not used: one owner needs no more, and the list is checked where the data is.

## Clerk and Convex

- `@clerk/nextjs` 7.11.0 and `@clerk/ui` 1.47.2, pinned. Newer releases were younger than pnpm's `minimumReleaseAge`, and installing them would have added exclusions to `pnpm-workspace.yaml`; the older ones need none.
- Clerk loads only under `/admin`. `clerk init` (run on 2026-12-05 to pull the keys) wrapped the root layout in `ClerkProvider` and added `/sign-in` and `/sign-up`; the owner chose to undo that and keep the forms under `/admin`. Do not run `clerk init` here again: use `clerk link` and `clerk env pull`.
- Within `/admin`: `ClerkProvider` and the signed-in Convex client (`ConvexProviderWithClerk`) are in `src/app/admin/layout.tsx`, and the proxy matches only `/admin` and `/admin/:path*`. The public pages load neither, and keep the plain Convex client.
- `convex/auth.config.ts` names Clerk's issuer from `CLERK_JWT_ISSUER_DOMAIN`, with `applicationID` `convex`. The deployment refuses an auth config that reads a variable it does not have, so the read is inside `try`/`catch`: without the variable, Convex accepts no sign-in and every admin call answers `signed-out`. `"CLERK_JWT_ISSUER_DOMAIN" in process.env` is not a substitute: it is false on the deployment even when the variable is set (checked on a local backend, 2026-12-05).
- **No keyless mode.** Clerk can create a development application by itself when it finds no keys. The proxy runs Clerk only when both keys are set, and the pages load Clerk only with a publishable key; otherwise each admin page says "Sign-in is not set up" and loads nothing from Clerk.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is public by design: it names the Clerk instance and grants nothing. `tests/server-only-keys.test.ts` allows that name alone, and checks that only `src/proxy.ts` reads `CLERK_SECRET_KEY`.

## The dashboard

- `/admin` redirects to `/admin/embeddings` in `next.config.ts`, so no page renders only to redirect.
- `adminEmbeddings:overview` (a query, so the page updates live) returns the search settings, up to 50 models with their role (serving search, rollback target) and last successful indexing, and the 100 newest jobs with their progress, failures and error. It reads the small rows, never vectors.
- `adminEmbeddings:coverage` (an action) measures one model's coverage of everything search reads, as `validate` does, on request. It reads `embeddingRecords` only and sends nothing to OpenAI.
- The page shows failed jobs first, then cards for the model serving search, the rollback target and the last successful indexing, then the models and jobs tables.
- `/designs/admin` (development only) shows the dashboard with sample data, without sign-in. Its action buttons open the real confirmations; confirming one is refused, because the preview has no sign-in.

## Actions (P7.5)

- `convex/adminEmbeddingActions.ts` holds eight public functions: `startBackfill`, `pauseJob`, `resumeJob`, `validate`, `activate`, `rollback`, `retire` and `cleanup`. Each calls `asAdmin` (`convex/lib/admin.ts`), which checks for an administrator before anything else, then calls the internal function the command line uses (ADR 0013) with the same arguments. The wrappers add no rule and skip none: every refusal, such as activating a model that is not `ready` or retiring the rollback target, comes from the internal step.
- A deployment hides a plain `Error`'s message from the browser. `asAdmin` passes a refusal from the step on as a `ConvexError` with `{ code: "failed", message }`, so the page can say why; refusals for who is calling keep `signed-out` and `forbidden`.
- `validate` takes only the model. It runs on the committed query set (`evaluation/search-queries.json`), which is bundled with the functions (`convex/lib/search/querySet.ts`): the page cannot send another set, and the dashboard and `scripts/validate-model.mjs` use the same one. The report is shown in the dialog but not saved in `evaluation/reports/`; the script remains the way to keep one. The local backend (`scripts/with-local-backend.mjs`) copies that file beside `convex/` for the bundle.
- `adminEmbeddings:overview` also returns the allowlisted models with no record (which a backfill would register), the query set's version, status and size, and each job's `maxVectors`.
- **Where each action appears.** A model's row: Backfill (allowlisted, neither active nor retired; a second run catches up), Validate (building), Activate (ready, not active), Retire (neither active nor retired), Delete vectors (retired). The rollback card: Roll back, when a model serves search. A job's row: Pause (running) and Resume (paused or failed). Below the models: Start backfill, for each allowlisted model with no record. The active model gets none; a catch-up for it stays on the command line (`embeddingJobs:start`).
- **Confirmations.** Nothing runs before the confirmation, and the dialog stays open with the result or the reason it was refused. Each says what changes and whether OpenAI is called: Backfill and Resume take an optional limit on vectors, for a trial; Validate states the number of requests (up to two per query); Roll back offers to switch despite incomplete coverage (`allowIncomplete`); Retire on the rollback target needs "give up rolling back" ticked (`endRollback`); Delete vectors needs the model's name typed, because it cannot be undone.
- A real deployment still needs the owner's approval before a backfill, a validation, a cutover or a cleanup (ADR 0013); the confirmation is where an administrator gives it.

## Setting it up (owner)

1. Create a Clerk application (the owner's action) and activate its Convex integration in the Clerk dashboard. It gives the Frontend API URL, which is the issuer. Done 2026-12-05: "Cross Ref" (`app_3N467CZxhV9KMICT9h20oAUvf5B`), development instance only so far. Its Convex integration is active: the dev deployment accepted the owner's sign-in.
2. In `.env.local` (and the host's environment later): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`. `clerk link` then `clerk env pull` writes them (done 2026-12-05).
3. On the Convex deployment: `npx convex env set CLERK_JWT_ISSUER_DOMAIN <Frontend API URL>`, then push the functions (`npx convex dev` or a deploy). Done on the dev deployment, 2026-12-05.
4. Sign up or sign in at `/admin`, copy the user ID the page shows, then `npx convex env set ADMIN_USER_IDS <user ID>`. Done on the dev deployment for the owner's account, 2026-12-05; `clerk users list` also shows the ID.

## Consequences

- Clerk is a dependency now, for the admin pages only ([ADR 0001](0001-stack-and-versions.md)).
- `adminEmbeddings.ts` adds two public functions and `adminEmbeddingActions.ts` eight; every one checks the caller (tested in `tests/convex/adminEmbeddings.test.ts`, `tests/convex/adminEmbeddingActions.test.ts` and `tests/convex/upserts.test.ts`). An administrator's Clerk account can now change what search serves and delete vectors, so it should have a second factor.
- The new functions reach the dev deployment only when it is pushed (`npx convex dev`), with the owner's approval.
