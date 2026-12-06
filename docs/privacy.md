# Privacy and third-party processing

P8.5 ([issue 53](https://github.com/Cancey-Dejean/cross-app/issues/53)), 2026-12-05, written from the code on `main` at that date. Plan section 11: questions may reveal beliefs or personal concerns, so they are not kept or logged, and sending them to OpenAI is disclosed.

This is a record of what the app does, not a privacy policy and not legal advice. Whether a published policy or notice is needed, and its wording, is the owner's decision (see [Open](#open)).

## Visitors

Visitors do not sign in. The public pages set no cookies, load no analytics or advertising, and load nothing from Clerk. Fonts are served from the app itself (`next/font`), not from Google.

| Data | Where it goes | Kept | Why |
|---|---|---|---|
| The search question | The app's `/api/search` on Vercel, then Convex. Text questions (not references) go to OpenAI once a model is active | Not stored by the app; never logged by the app ([ADR 0015](decisions/0015-security-and-cost-controls.md#monitoring-p83)) | To find passages |
| The question, at OpenAI | OpenAI's embeddings API, from Convex | OpenAI: not used for training by default; abuse-monitoring logs up to 30 days ([sources and limits](sources-and-limits.md#openai-embeddings)) | To find passages by meaning |
| A random tab ID | Session storage in the browser, sent with each search | In the browser until the tab closes; in Convex's limit rows for about a day | One tab's fair share of searches |
| The IP address | Read by `/api/search` on Vercel only; Convex gets an HMAC of it (IPv6: of its /64), never the address | The hash: in limit rows for about a day | One address's fair share |
| Search counts | Convex (`searchMetrics`) | 90 days | Totals by hour: no question, tab, address or result |
| The page address, including a search question in `?q=` | Vercel serves it and may log requests; the browser keeps it in history | Per Vercel's and the browser's own settings (not checked) | It is how search pages are linked and shared |

Reading the Bible, comparing translations and following cross-references send nothing about the visitor beyond the request for the page and its data.

**The question is in the page's address** (`/search?q=…`), so it is in the browser's history, in any link someone shares, and in the requests Vercel serves. The app's own code does not log it. Vercel's runtime logs for production show the path, `/search`, without the query (checked 2026-12-05 with `vercel logs --json`); whether any other Vercel record keeps it, and for how long, was not checked.

## Administrators

| Data | Where it goes | Kept |
|---|---|---|
| Account (email, sign-in details, user ID) | Clerk | By Clerk, for as long as the account exists |
| User ID | `ADMIN_USER_IDS` on the Convex deployment | Until removed |
| Clerk's cookies | Set under `/admin` only | Per Clerk |

## Third parties

| Service | What it receives | Their terms |
|---|---|---|
| Vercel | Every page request, `/api/search` bodies, IP addresses | Vercel's privacy policy and data processing terms |
| Convex | All stored data; search requests (question, tab ID, address hash) | Convex's terms |
| OpenAI | Text questions, when a model is active; Bible passages, when embedding | [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) |
| Clerk | Administrators only | Clerk's terms |
| Free Use Bible API | Requests from Convex while importing; nothing about visitors | [Sources and limits](sources-and-limits.md#free-use-bible-api) |

None of these policies was reviewed for this page.

## What visitors are told

The home page says: "Questions and topics are sent to OpenAI to find passages by meaning." That is true once a model is active; until then, nothing goes to OpenAI. Nothing else is published.

## Where the code enforces this

- The search route and Convex's search log only what failed, never the request: `src/app/api/search/route.ts`, `convex/search.ts`. `tests/convex/search.test.ts` searches for a question, then checks that no stored row contains it.
- The address is hashed before it leaves Vercel: `src/lib/search-gateway.ts`, tested in `tests/search-gateway.test.ts`.
- Retention: `convex/crons.ts` deletes limit rows after a day and search counts after 90 days.
- Keys stay on the server: `tests/server-only-keys.test.ts`.

## Open

- Whether to publish a privacy notice or policy, and where. A page would be new UI and needs a design.
- Vercel: its runtime logs show no `?q=` (2026-12-05); whether any other record keeps it, and for how long, on the Hobby plan.
- OpenAI's data controls for the production project (P8.1): check the retention settings available to it.
- Which countries the app serves (also needed for the KJV question in [licensing](licensing.md)).
