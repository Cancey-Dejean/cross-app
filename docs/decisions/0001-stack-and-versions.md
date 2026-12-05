# 0001: Stack and version pinning

Status: Accepted, 2026-11-29

## Decision

- Next.js App Router, React, TypeScript, Tailwind CSS v4 and shadcn/ui (Base UI), with Convex for the database and backend (plan section 3). Vercel is the planned host for the web app.
- pnpm, at the version in `packageManager`. Direct dependencies use exact versions, and `pnpm-lock.yaml` is committed.
- Node.js 24 in CI and `.nvmrc`; `engines` allows 24 and newer.
- No generative model. Sanity and Clerk are not MVP dependencies. Clerk was added in P7.4 for the admin pages only ([ADR 0014](0014-admin-access.md)).

## Consequences

Upgrades are deliberate changes to `package.json` and the lockfile. This Next.js version differs from older ones: read `node_modules/next/dist/docs/` first (see `AGENTS.md`).
