# Operations runbook

P8.5 ([issue 53](https://github.com/Cancey-Dejean/cross-app/issues/53)), 2026-12-05. How to set up, change, watch and recover the running app. The reasons behind each step are in the [decision records](decisions/README.md); this page links to them rather than repeating them.

**Status.** Production runs since 2026-12-05 (P8.1, [issue 49](https://github.com/Cancey-Dejean/cross-app/issues/49)) at <https://cross-app-tawny.vercel.app>, with **no scripture yet**: search and the reader wait for [step 6](#first-production-setup-p81). [First production setup](#first-production-setup-p81) marks each step done or still to do. Procedures marked *(dev)* have been run on the cloud development deployment only.

## Rules

- **Owner's approval first** for anything that costs money, uses storage, or changes what visitors get: imports, embedding jobs, validations, activation, rollback, retiring or deleting vectors, restoring a backup, and changing a secret. Record each in the [checklist](checklist.md) with its date.
- **Commands run against the development deployment by default**, the one in `.env.local`. Add `--prod` to a `npx convex` command for production. Read the command twice before adding `--prod`.
- **Nothing here deletes data** except `embeddingCutover:cleanup` and `npx convex import --replace-all`. Both cannot be undone; make a backup first.
- Never paste a secret into an issue, a pull request, a commit or a chat. `.env.local` and `backups/` are ignored by Git.

## What runs where

| Part | Where | What it does | Its state |
|---|---|---|---|
| Web app | Vercel project `cross-app`; production <https://cross-app-tawny.vercel.app>, built from `main` only | Pages, `/api/search` (adds the gateway secret and the address hash), `src/proxy.ts` for `/admin` | None |
| Functions and data | Convex project `cross-ref-app`: development `watchful-rooster-819`, production `small-pelican-10` | Scripture, passages, vectors, search, limits, counts, jobs, admin checks | Everything |
| Embeddings | OpenAI | Passage vectors (jobs) and query vectors (search) | None kept by the app |
| Admin sign-in | Clerk, application "Cross Ref" | Signs in administrators for `/admin` only | Admin accounts |
| Scripture and cross-references | Free Use Bible API | Read only while importing; never at search time | None |
| CI | GitHub Actions | Lint, types, unit tests, browser tests, a restore test, on every pull request | None |

## Settings and secrets

Each secret has a different value in development and production ([ADR 0015](decisions/0015-security-and-cost-controls.md#secrets)). `.env.example` describes each one.

| Name | Set on | Secret | Notes |
|---|---|---|---|
| `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local` (written by `npx convex dev`); Vercel gets the URL from `npx convex deploy` | No | The URL is public |
| `CONVEX_DEPLOY_KEY` | Vercel, Production only | Yes | The production deploy key `vercel-production`; lets the build push functions |
| `ENABLE_EXPERIMENTAL_COREPACK` | Vercel, Production | No | `1`, so the build uses the pnpm in `package.json` (`packageManager`), not the one Vercel picks from the lockfile |
| `SEARCH_GATEWAY_SECRET` | Convex **and** Vercel (or `.env.local`), the same value | Yes | At least 32 characters: `openssl rand -hex 32`. Without it search answers "not set up" |
| `OPENAI_API_KEY` | Convex only | Yes | A separate OpenAI project and key for production, with a budget. Not set on production yet (step 9) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex only | No | The Clerk instance's Frontend API URL |
| `ADMIN_USER_IDS` | Convex only | No, but private | Clerk user IDs, comma-separated |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Vercel or `.env.local` | No | Leave empty to keep `/admin` off |
| `CLERK_SECRET_KEY` | Vercel or `.env.local` | Yes | Read only by `src/proxy.ts` |

```bash
npx convex env list
```

```bash
npx convex env set SEARCH_GATEWAY_SECRET <value>
```

`npx convex env list` prints values: run it where nobody can see the screen. A changed Vercel variable reaches the site only with the next deployment.

## First production setup (P8.1)

In this order. Each step says what to check before going on. Steps 1 to 4 and 8 ran on 2026-12-05; the rest wait for the owner.

1. **Convex production deployment** *(done)*. `small-pelican-10` already existed. The deploy key was made and handed to Vercel in one pipe, so it was never shown:
   ```bash
   npx convex deployment token create vercel-production --prod | grep '^prod:' | vercel env add CONVEX_DEPLOY_KEY production --sensitive
   ```
2. **Vercel project** *(done)*. `vercel project add cross-app`, `vercel link --project cross-app`, then `vercel git connect` for `Cancey-Dejean/cross-app`.
   - `vercel.json` holds the build command, `npx convex deploy --cmd 'pnpm build'`, and builds `main` only (`git.deploymentEnabled`). `npx convex deploy` builds the site with `NEXT_PUBLIC_CONVEX_URL` pointing at production, then pushes the functions and schema ([Convex on Vercel](https://docs.convex.dev/production/hosting/vercel), read 2026-12-05).
   - The project settings repeat the build command (with Node 24.x) and add an Ignored Build Step, `if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then exit 1; else exit 0; fi`, so a branch without `vercel.json` does not build either.
   - **No previews.** Pull requests get no Vercel build, so no preview needs a Convex key. CI checks pull requests instead. Never give a preview the production key.
   - `ENABLE_EXPERIMENTAL_COREPACK=1` on Production (see [Settings](#settings-and-secrets)).
3. **Secrets** *(done)*. A new gateway secret, piped to both sides so it was never shown:
   ```bash
   SECRET=$(openssl rand -hex 32)
   printf '%s' "$SECRET" | npx convex env set --prod SEARCH_GATEWAY_SECRET
   printf '%s' "$SECRET" | vercel env add SEARCH_GATEWAY_SECRET production --sensitive
   unset SECRET
   ```
   Run the four lines in one shell. Changing the secret later: the same, with `vercel env update` for Vercel, then redeploy; search fails between the two.
   `OPENAI_API_KEY` was removed from production (`npx convex env remove --prod OPENAI_API_KEY`): it held a key that was not a production project's. The owner sets a production key before step 9, by piping it in rather than typing it on the command line (`pbpaste | npx convex env set --prod OPENAI_API_KEY`). Clerk's values (step 5) come later.
4. **First deployment** *(done)*. A Git deployment of `main` (`f4bce1c`). Checked:
   - The home page loads at <https://cross-app-tawny.vercel.app>. The deployment's own URLs and `cross-app-canceydejeans-projects.vercel.app` ask for a Vercel sign-in (Vercel Authentication, the default); only the production domain is public.
   - `/admin/embeddings` says sign-in is not set up.
   - `/search?q=pig` reaches Convex: the Vercel log says "Search failed in Convex", not "not set up", so the gateway secret matches. With no scripture, it shows "Search didn’t finish", and Convex logs `Translation "BSB" has no recorded approval`. Expected until step 6; the reader pages say "not found" until then too.
5. **Admin sign-in.** Create Clerk's production instance and follow [ADR 0014, Setting it up](decisions/0014-admin-access.md#setting-it-up-owner) with `--prod`: the production keys on Vercel, `CLERK_JWT_ISSUER_DOMAIN` and then `ADMIN_USER_IDS` on Convex. Turn on a second factor for the administrator's account. Re-run axe on `/admin/sign-in` with the production keys (see the checklist's open issue).
6. **Scripture** (owner's approval, and storage first). See [Importing scripture](#importing-scripture), with `--prod`. Check the counts against `books.json`: 31,086 BSB verse texts and 31,098 WEB ones plus 5 footnote-only verses ([sources and limits](sources-and-limits.md)).
   - **Storage, measured 2026-12-05.** Convex counts rows and indexes, each index as another copy of its table, against the team's whole allowance: 0.5 GB on the Free plan ([limits](https://docs.convex.dev/production/state/limits), read 2026-12-05). The development deployment's export holds 101 MB of documents (both translations, partial vectors), about 280 MB counted that way. Production's scripture alone would be about 225 MB, so both together come to about 0.5 GB. P8.1 did not import. The owner decides first: free space on development (its vectors, about 57 MB counted that way, or one translation), or a paid plan.
   - The import's writes count toward Database I/O as well: 1 GB a month on the Free plan, with 0.28 GB already used in December.
7. **Cross-references** (owner's approval, and the owner's open questions in [ADR 0010](decisions/0010-cross-references.md#open-questions-owner), including storage). See [Importing cross-references](#importing-cross-references).
8. **Search settings,** once *(done)*:
   ```bash
   npx convex run --prod embeddingAdmin:ensureSearchConfig '{"rankingConfigVersion":"1"}'
   ```
   Without it, `embeddingCutover:activate` refuses: "Search settings do not exist yet". Search runs keyword only until a model is active.
9. **First embedding model** (owner's approval: OpenAI cost and storage). See [Embeddings](#embeddings). Until then search says "Keyword matches only".
10. **Budget alerts** in OpenAI, Convex and Vercel ([ADR 0015](decisions/0015-security-and-cost-controls.md#budget-alerts-owner-with-p81)).
11. **First backup,** then a test restore on a deployment that can be overwritten. See [Backups](#backups-and-restoring).
12. **Smoke test:** the checks in [After each deployment](#after-each-deployment), plus one search by meaning that does not say "keyword only".

## Changing the app

- Merge to `main`. Vercel builds it: `npx convex deploy` builds the site, then pushes Convex's functions and schema, and Vercel serves the new site after that. A failed build pushes nothing. CI must pass first.
- **A schema change is checked against the data already stored.** A push that the data does not fit fails, and the site is not deployed. Make new fields optional, backfill, then require them.
- **Convex is pushed before the new site goes live,** so old pages still open in browsers talk to the new functions for a while. Keep public functions' arguments and answers compatible for one release.

### After each deployment

- `/`, `/search?q=pig`, `/bible/bsb/mark/7#verse-19`, `/compare/mark/7?verses=19`, `/explore/MRK.7.19` and `/no/such/page` load, with no errors in the browser console.
- `/search?q=pig` does not say "Search didn’t finish". It says "keyword only" only if no model is active.
- `/admin/embeddings` asks to sign in (until step 5: says sign-in is not set up).
- Convex's logs (dashboard, or `npx convex logs --prod`) show no new errors.
- Use <https://cross-app-tawny.vercel.app>: other URLs of the project ask for a Vercel sign-in.

### Undoing a deployment

- **The site:** `vercel rollback`, or Instant Rollback in the Vercel dashboard, serves the previous build again. On the Hobby plan only the one just before.
- **It does not roll back Convex.** The functions and schema stay as the newer deployment pushed them. If the bad change was in `convex/`, revert the commit and merge it, so a new deployment pushes the old functions. If the schema changed, check that the old schema still fits the data first.
- `vercel promote <deployment>` undoes a rollback and lets new pushes deploy again.

## Routine checks

Weekly, and after any change to search or embeddings:

```bash
npx convex run --prod searchMetrics:summary '{"days": 7}'
```

- **Failures** above zero: see [Search fails](#search-fails-for-everyone).
- **Keyword only**, by reason: `embedding-failed` means OpenAI refused or timed out; `embedding-limit` means the 300-a-minute cap on query vectors was reached; `no-active-model` means no model serves search.
- **p95 latency:** compare with earlier weeks and with the [evaluation baselines](search-evaluation.md#baselines).
- `/admin/embeddings`: no failed jobs; the active model's coverage complete.
- Usage pages: Convex (function calls, database I/O, storage), OpenAI (tokens, spend), Vercel (function invocations and duration).
- A backup is no more than a week old (see below).

Counts are kept 90 days and limit rows a day; daily jobs delete the rest (`convex/crons.ts`).

## When something goes wrong

### Search fails for everyone

Visitors see "Search didn’t finish". `/api/search` answers:

- **503 `not-set-up`:** `SEARCH_GATEWAY_SECRET` is missing or shorter than 32 characters on Vercel. If Vercel's and Convex's values differ, Convex refuses and the route answers 502 instead. Set the same value on both and redeploy the site.
- **504 `timeout`:** Convex took over 15 seconds. Check Convex's status and logs.
- **502 `failed`:** anything else. Convex's logs have the cause; the route logs only that it failed.

The search route never logs the query. Neither does Convex.

### "Too many searches"

Normal for one busy visitor (10 at once, then 20 a minute), one address (30, then 60 a minute) or everyone together (600 a minute) ([ADR 0015](decisions/0015-security-and-cost-controls.md#limits-by-ip-address)). If it is everyone, look for one source of traffic in Vercel's logs. Vercel Firewall rules can block it in front of the app. Change the limits in `convex/lib/search/limits.ts` only with the owner, because they bound the cost.

### Keyword only, with a model active

The search counts say which reason.

- `embedding-failed`: check OpenAI's status page, the key (`OPENAI_API_KEY` on Convex), and the OpenAI project's budget and rate limits. Search keeps working on keywords meanwhile and says so. Nothing needs undoing when OpenAI comes back.
- `embedding-limit`: more than 300 query vectors a minute. If it lasts, find out why before raising the cap: it is what bounds the OpenAI bill.

### Pages say "This page didn’t load"

A Convex query failed. Check Convex's status, the logs, and the plan's limits: past the Free plan's database I/O or function calls, Convex may refuse calls ([unresolved issues](checklist.md#unresolved-issues)). "Try again" on the page retries.

### Results show, but the reading pane stays grey

The browser cannot keep its live connection to Convex. Search still works, through `/api/search`. Check Convex's status. Nothing on the page says so yet (open issue).

### A model gives worse results after activation

```bash
npx convex run --prod embeddingCutover:rollback '{}'
```

It switches back to the previous model, if its vectors are still complete ([ADR 0013](decisions/0013-embedding-migration.md#activation-rollback-and-cleanup-p73)).

### A secret leaked

Replace it at once, then find how it leaked.

- `OPENAI_API_KEY`: create a new key in the OpenAI project, `npx convex env set --prod OPENAI_API_KEY <new>`, then revoke the old one. Check the project's usage for spending you don't recognise.
- `SEARCH_GATEWAY_SECRET`: make a new one, set it on Convex, then on Vercel, then redeploy the site. Search fails between the two, for a few minutes.
- `CLERK_SECRET_KEY`: roll it in Clerk's dashboard, set it on Vercel, redeploy.
- `CONVEX_DEPLOY_KEY`: delete it in the Convex dashboard, generate another, set it on Vercel.
- An administrator's Clerk account: remove its ID from `ADMIN_USER_IDS` first, then deal with the account.

### Data is wrong or lost

- Scripture, passages, cross-references and vectors can be rebuilt from their sources ([ADR 0015](decisions/0015-security-and-cost-controls.md#backups-and-recovery-p83)). Rebuilding one translation or chapter is usually smaller than a restore.
- Otherwise restore a backup (below). It replaces everything written since, including search counts.

### A source must be taken down

```bash
npx convex run --prod rights:disable '{"code":"ENGWEBP","reviewedBy":"<name>","notes":"<why>"}'
```

The translation disappears from the reader, the comparison and search at once; its data stays until it is deleted on purpose. Record the decision in [ADR 0005](decisions/0005-source-allowlist.md).

## Procedures

### Importing scripture

Only a translation [ADR 0005](decisions/0005-source-allowlist.md) approves. Full imports need the owner's approval. Run on dev in 2026-11 for BSB and WEB *(dev)*.

```bash
npx convex run rights:approve '{"code":"BSB","reviewedBy":"<name>"}'
```

```bash
npx convex run fullImport:start '{"translationCode":"BSB","confirmFull":true}'
```

- `books` instead of `confirmFull` imports some books only: `'{"translationCode":"BSB","books":["MRK"]}'`.
- Progress is in the `importRuns` table, failures in `importFailures`. `fullImport:resume '{"runId":"<id>"}'` carries on a run that stopped; `fullImport:abandon '{"runId":"<id>","reason":"<why>"}'` ends it.
- A second run of the same translation writes nothing that has not changed.
- Importing a chapter rebuilds its passages too. `passages:rebuild '{"translationCode":"BSB"}'` does it for every stored chapter, after a change to how passages are cut.
- Afterwards, list the verses not every translation has, for the owner's review, with `reports:unmatchedVerses` (paginated: `'{"paginationOpts":{"numItems":500,"cursor":null}}'`).

### Importing cross-references

After scripture: a reference to a verse not yet stored is quarantined until the chapter is imported again ([ADR 0010](decisions/0010-cross-references.md#importing)). Not run in full anywhere yet.

```bash
npx convex run crossReferences:start '{"datasetId":"open-cross-ref","confirmFull":true}'
```

`crossReferences:resume` and `crossReferences:abandon` work like the scripture import's. `reports:quarantinedCrossReferences` lists what was set aside, by reason.

### Embeddings

The first model and every later one go through the same steps ([ADR 0013](decisions/0013-embedding-migration.md#commands)); the dashboard at `/admin/embeddings` runs the same steps with confirmations ([ADR 0014](decisions/0014-admin-access.md#actions-p75)). Each needs the owner's approval.

1. **Trial batch:** `embeddingMigration:startBackfill` with the model's identity and `"maxVectors":500`. Check that the reply names the model, and measure the storage used. Done on dev for `text-embedding-3-small`: 500 vectors *(dev)*.
2. **Backfill:** `embeddingJobs:resume '{"jobId":"<id>","maxVectors":null}'`. About 36,500 passages for the BSB.
3. **Validate:** `node scripts/validate-model.mjs --model <id> --label <name>` (add `-- --prod` for production). It compares the model with what search serves now and marks it `ready` only if every gate passes.
4. **Activate:** `embeddingCutover:activate '{"modelConfigId":"<id>"}'`. Then run `node scripts/evaluate-search.mjs --label <name>` and compare.
5. **Later, on purpose:** `retire`, then `cleanup` of the old model. Cleanup deletes vectors and cannot be undone.

Costs and gates are in ADR 0013. Check OpenAI's pricing page before each run.

### Backups and restoring

```bash
npx convex export --prod --path backups/$(date +%F).zip
```

- Keep exports private: they hold every table. `backups/` is ignored by Git. Keep a copy off this computer.
- On the Free plan, nothing makes backups automatically: export weekly and before every risky step (a restore, a cleanup, a schema change that removes fields). Convex's scheduled backups need the Pro plan.
- **Restoring** replaces every table, and loses whatever was written since the export. Export first, then:
  ```bash
  npx convex import --prod --replace-all backups/<date>.zip
  ```
  Check afterwards: the [After each deployment](#after-each-deployment) pages, and `searchMetrics:summary`.
- `pnpm test:recovery` tests the same round trip on a throwaway local backend in CI. A restore on a cloud deployment has not been tested yet.

### Adding or removing an administrator

The person signs in at `/admin`, which shows their Clerk user ID. Add it to the comma-separated list:

```bash
npx convex env set --prod ADMIN_USER_IDS <id>,<id>
```

To remove someone, set the list without their ID. It applies to their next call; nothing needs redeploying.

### Running the checks locally

| Command | What it runs |
|---|---|
| `pnpm lint` | ESLint |
| `pnpm typecheck` | Route types and TypeScript, for the app and `convex/` |
| `pnpm test` | Vitest, with an in-memory Convex mock |
| `pnpm test:e2e` | A throwaway local Convex backend with the fixtures, a production build, Playwright and axe in Chromium (wide and 375 pixels) and WebKit |
| `pnpm test:recovery` | Exports a throwaway backend, empties two tables, restores and compares every row |

None of them reach a cloud deployment, OpenAI or the Free Use Bible API. Set `CONVEX_TEST_HOME` to a folder to keep the downloaded backend between runs.

## Not verified yet

- Production steps 5 to 7 and 9 to 12, and the checks in [After each deployment](#after-each-deployment) that need scripture.
- A restore on a cloud deployment.
- That a push to a branch other than `main` builds nothing on Vercel: set up on 2026-12-05, not yet seen happen.
- How long a full backfill, cleanup or cross-reference import takes on a cloud deployment.
