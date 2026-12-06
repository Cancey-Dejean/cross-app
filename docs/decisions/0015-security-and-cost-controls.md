# 0015: Security and cost controls before production

Status: Proposed (P8.2, P8.3)

Plan section 11 asks for limits per user or IP address where appropriate, concurrency caps, request timeouts, budget alerts, server-only keys and separate development and production credentials. This records what P8.2 added and what it found already in place, and the monitoring and backups P8.3 added. Production itself is P8.1.

## Limits by IP address

Convex never sees a caller's IP address, and a browser could claim any address it liked. So search now goes through the web app's server:

- The search page posts to `/api/search` (`src/app/api/search/route.ts`), not to Convex. The route reads the caller's address, then calls Convex's `search:search` with the request, a keyed hash of the address, and `SEARCH_GATEWAY_SECRET`.
- `search:search` refuses any call without that secret (`convex/lib/search/gateway.ts`), before it counts anything. A caller who skips the web app and calls Convex directly cannot give it, so cannot skip the address limit. The secret is compared in constant time. Without a secret of at least 32 characters on the deployment, search answers "not set up" rather than running unprotected.
- The address is read only on Vercel (`VERCEL=1`), from `x-vercel-forwarded-for`, then `x-real-ip`, then `x-forwarded-for`. Vercel sets these itself and does not pass on a caller's own ([request headers](https://vercel.com/docs/headers/request-headers), read 2026-12-05). Elsewhere, including development and the browser tests, a caller could set them, so there is no address limit there and the other limits still apply.
- Convex gets an HMAC-SHA256 of the address with the gateway secret, never the address itself: limit rows cannot be turned back into addresses by trying them all. IPv4 addresses are hashed whole; IPv6 addresses by their /64, since one home or phone usually holds a whole /64 and could otherwise pick a new address for each search.
- The route rebuilds the request field by field, so a browser cannot send its own secret or address. It accepts at most 16 KB, answers 429 with `Retry-After` when Convex refuses, and never logs or keeps the query.
- The new limit, in `convex/lib/search/limits.ts`: **each address**, 30 at once, then 60 a minute. It sits between a visitor's (10 at once, 20 a minute) and everyone's (600 a minute): people behind one school or phone network share an address, and one address can use at most a tenth of everyone's budget. A refused search is still undone in full.
- Each search is now also a Vercel function call, and its time counts against the Vercel plan.

Not chosen: Vercel Firewall rate limits, which would need the production project first (P8.1) and would sit outside the code and its tests. They can be added in front later.

## Timeouts and size limits

- New: `/api/search` waits 15 seconds for Convex, then answers 504; the route's `maxDuration` is 20 seconds.
- Already there (P4.5, P3.1): a query embedding gets 5 seconds and 200 KB, then search goes on with keyword results; batch embedding requests get 60 seconds. A raw query over 2,000 characters is refused before it is normalized, then the 2 to 200 character rule applies. A reference may cover at most 200 verses.

## Concurrency

- Search: a visitor may run 10 searches at once, an address 30. Query embeddings, the part that costs money per search, are limited to 300 a minute in all. Convex also limits how many actions a deployment runs at once; this code does not change that.
- Embedding jobs (P3.4) send one batch of 64 passages at a time per job, and a job can be limited to a number of vectors (`maxVectors`). Only administrators can start them (ADR 0014).

## What the limits cost at most

Estimates, from the limits above and the prices in [sources and limits](../sources-and-limits.md); check the pricing pages before relying on them.

- Query embeddings: at most 300 a minute, 432,000 a day. At about 50 tokens a query that is about 21.6 million tokens a day: about US$0.43 a day with `text-embedding-3-small` (US$0.02 per million) and about US$2.81 with `text-embedding-3-large` (US$0.13 per million). A query is at most 200 characters; if every one used 200 tokens, the ceiling would be about US$1.73 and US$11.23 a day.
- Searches: at most 600 a minute in all. Each runs several Convex functions and one Vercel function. Sustained, that is far past the Convex Free plan's monthly function calls. The limits stop one caller from running up costs; they do not keep a busy service within a free plan.

## Budget alerts (owner, with P8.1)

These live in each provider's dashboard, not in the code:

- **OpenAI:** a separate project and key for production, with a monthly budget and an alert on it. The development key stays on the development deployment only.
- **Convex:** the team's usage page, and any spending limit or alert its plan offers, for function calls, database I/O and storage.
- **Vercel:** spend management on the production project, for function invocations and duration.

## Secrets

- `OPENAI_API_KEY`, `ADMIN_USER_IDS` and `CLERK_JWT_ISSUER_DOMAIN` are set only on the Convex deployment. `CLERK_SECRET_KEY` is read only by `src/proxy.ts`. `SEARCH_GATEWAY_SECRET` is set on both sides and read only by `/api/search` and Convex. Tests check each of these, that no `NEXT_PUBLIC_` variable holds a key, secret or token, and that no browser code imports the search route's helpers.
- `.env*` files are ignored except `.env.example`, which holds no values. A search of every branch's history on 2026-12-05 found no OpenAI, Clerk or Convex keys or private keys.
- Development and production get different values for every secret. The gateway secret is made with `openssl rand -hex 32` and set with `npx convex env set`.
- The embedding provider's address is fixed in code; administrators choose a model from an allowlist, never a network address (plan section 11, SSRF).

## Monitoring (P8.3)

Plan section 11 asks to track embedding tokens, search latency, failure rate, corpus coverage, job retries and how often search falls back, without private query content.

- **Search** (`convex/searchMetrics.ts`): each search the limits admit adds to counts for its UTC hour, in one of 8 rows chosen at random so busy hours don't conflict. The counts are: searches; references; hybrid; keyword-only, by reason (no active model, embedding failed, embedding limit); empty answers; queries refused with a reason; failures; query tokens; and latency in buckets up to 10 seconds. No query, visitor, address or result is stored, and nothing is logged. A test checks this with a query it then looks for.
- Refusals by the limits or the gateway write nothing, so a flood of them cannot fill the table; Convex's own logs show them. Evaluation and internal ranking are not counted. If writing the counts fails, the search still answers.
- Each search writes one more row update: one more Convex function call per search.
- Read them with `npx convex run searchMetrics:summary '{"days": 7}'`: totals and day by day, with upper bounds for p50 and p95. Up to 31 days at a time.
- **Embeddings:** jobs already record attempts, retries, tokens and errors, and the dashboard (ADR 0014) shows coverage and failures. P8.3 adds nothing there.
- **Retention:** search counts are kept 90 days, then deleted by a daily cron. Limit rows are deleted after a day (P4.5). Convex keeps function logs for as long as its plan says.
- Not yet: a dashboard card for the search counts, and alerts on them. Both can come with production.

## Backups and recovery (P8.3)

- **Making a backup:** `npx convex export --path backups/<date>.zip` (add `--prod` for production) writes every table to a ZIP. It works on any plan. Convex's scheduled daily or weekly backups (kept 7 and 14 days) need the Pro plan ([backup and restore](https://docs.convex.dev/database/backup-restore), read 2026-12-05). `backups/` is ignored by Git: an export holds everything, so keep it private.
- **Restoring:** `npx convex import --replace-all <backup>.zip` replaces every table with the export's. Documents keep their `_id` and `_creationTime`, so references between tables still hold. It deletes whatever was written since the export, so make a fresh export first if there is anything to keep. This is an owner's step, never automatic.
- **Tested:** `pnpm test:recovery`, also run in CI, loads the scripture fixtures into a throwaway local backend, exports it, empties `books` and `verseTexts`, restores the export and checks that every row of the 8 scripture tables came back with the same ids and creation times.
- **Rebuilding instead:** everything but the owner's decisions can be rebuilt from sources. Scripture and cross-references are imported again from their sources (`importRuns` and `crossReferenceRuns` record each run). Passages are rebuilt from scripture (`passages:rebuild`), and vectors by a backfill of the registered model (`embeddingModels` keeps its configuration), at the OpenAI cost in [sources and limits](../sources-and-limits.md). Translation approvals and the active model are decisions: restore them from a backup or make them again.
- Not yet: a restore tested on a cloud deployment. That needs one the owner can afford to overwrite, with P8.1.

## Consequences

- `.env.local` and the Convex development deployment need `SEARCH_GATEWAY_SECRET` before search works against them. `pnpm test:e2e` makes a fresh secret for its throwaway backend.
- The address limit is tested with keyed hashes in `tests/convex/search.test.ts` and through the route in `tests/search-gateway.test.ts`. It runs for real only on Vercel.
- The browser no longer opens a Convex connection to search; the reading pane still reads chapters from Convex directly.
- Each search adds one Convex function call for its counts. The `searchMetrics` table grows by at most 8 rows an hour and loses rows after 90 days: about 17,000 rows at most.
