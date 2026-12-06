# 0002: Convex data layer and uniqueness

Status: Accepted, 2026-11-29

## Decision

- The tables and indexes follow plan section 6. The optional `topics` tables and the account tables are left out until needed.
- Convex document IDs join records. Stable keys such as `LEV.11.7` are the external references.
- Convex indexes are not unique constraints ([limits](../sources-and-limits.md#convex-limits)). Each logical key is written only through an internal upsert mutation that looks it up by index, then inserts or patches in the same transaction. Do not insert into these tables any other way.
- Upserts are internal functions, so a browser cannot call them. The scripture upserts are plain functions in `convex/lib/writers.ts`, so a chapter import can combine them in one transaction; `convex/scriptures.ts` exposes them as internal mutations. The rest are in `convex/embeddingAdmin.ts`. The only public functions are the read-only reader queries in `convex/reader.ts`. Later phases added search's two (ADR 0009) and the admin pages' two in `convex/adminEmbeddings.ts`, which check the caller ([ADR 0014](0014-admin-access.md)). `embeddingJobs` has no logical key yet; its writer comes with Phase 3.
- A translation upsert cannot approve or enable a translation. A change to the license, license URL or attribution returns it to pending.
- Headings and footnotes are stored in `chapterContents`, apart from verse text ([ADR 0008](0008-ingestion-and-reader.md)).
- Scripture, cross-references and user data never depend on embeddings. Indexes and vectors can be rebuilt from source data.

## Consequences

Console edits bypass the upserts and can create duplicates. A lookup that finds more than one record must fail loudly.
