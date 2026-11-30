# 0002: Convex data layer and uniqueness

Status: Accepted, 2026-11-29

## Decision

- The tables and indexes follow plan section 6. The optional `topics` tables and the account tables are left out until needed.
- Convex document IDs join records. Stable keys such as `LEV.11.7` are the external references.
- Convex indexes are not unique constraints ([limits](../sources-and-limits.md#convex-limits)). Each logical key is written only through an internal upsert mutation that looks it up by index, then inserts or patches in the same transaction. Do not insert into these tables any other way.
- Upserts are internal functions, so a browser cannot call them. They live in `convex/scriptures.ts` and `convex/embeddingAdmin.ts`. `embeddingJobs` has no logical key yet; its writer comes with Phase 3.
- A translation upsert cannot approve or enable a translation. A change to the license, license URL or attribution returns it to pending.
- Headings and footnote text are not stored yet. Phase 2 decides how, keeping them apart from verse text.
- Scripture, cross-references and user data never depend on embeddings. Indexes and vectors can be rebuilt from source data.

## Consequences

Console edits bypass the upserts and can create duplicates. A lookup that finds more than one record must fail loudly.
