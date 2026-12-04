/**
 * Writes one chapter of a cross-reference dataset in the caller's transaction:
 * all of it or nothing. Re-running with the same content and the same canonical
 * verses writes nothing.
 *
 * References resolve only to canonical verses that already exist, by key
 * (docs/decisions/0003). The importer never creates a verse. A reference that
 * does not resolve is quarantined with the reason, not stored as an edge.
 */
import type { ObjectType } from "convex/values";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import {
  CROSS_REFERENCE_PARSER_VERSION,
  parseCrossReferenceChapter,
} from "./ingest/crossReferences";
import { requireApprovedDataset } from "./ingest/datasets";
import { sha256 } from "./ingest/hash";
import { PayloadError } from "./ingest/parse";
import type * as fields from "./fields";
import { writeUnique } from "./upsert";

export type CrossReferenceInput = {
  datasetId: string;
  /** The raw response body, exactly as retrieved. */
  payload: string;
  sourceUrl: string;
  retrievedAt: number;
};

type Edge = Omit<ObjectType<typeof fields.crossReference>, "importId">;
type Quarantined = Omit<ObjectType<typeof fields.crossReferenceQuarantine>, "importId">;

const edgeKey = (edge: {
  sourceVerseId: string;
  targetStartVerseId: string;
  targetEndVerseId: string;
}) => `${edge.sourceVerseId}|${edge.targetStartVerseId}|${edge.targetEndVerseId}`;

export async function importCrossReferenceChapter(
  ctx: MutationCtx,
  input: CrossReferenceInput,
) {
  const approved = requireApprovedDataset(input.datasetId);
  const chapter = parseCrossReferenceChapter(JSON.parse(input.payload));
  if (chapter.datasetId !== approved.id) {
    throw new PayloadError(`payload is "${chapter.datasetId}", expected "${approved.id}"`);
  }
  // A different license or change notice means the reviewed terms may have changed.
  if (chapter.licenseUrl !== approved.licenseUrl) {
    throw new PayloadError(
      `license address "${chapter.licenseUrl}" differs from the reviewed one`,
    );
  }
  if (chapter.licenseNotes !== approved.licenseNotes) {
    throw new PayloadError(
      `license notes "${chapter.licenseNotes}" differ from the reviewed ones`,
    );
  }

  // Each canonical key is looked up once, and only looked up: never written.
  const found = new Map<string, Id<"verses"> | null>();
  async function verseId(key: string) {
    if (!found.has(key)) {
      const verse = await ctx.db
        .query("verses")
        .withIndex("by_key", (q) => q.eq("key", key))
        .unique();
      found.set(key, verse?._id ?? null);
    }
    return found.get(key)!;
  }

  const edges: Edge[] = [];
  const quarantined: Quarantined[] = [];
  for (const { verse, references } of chapter.verses) {
    const sourceKey = `${chapter.bookKey}.${chapter.chapter}.${verse}`;
    const sourceVerseId = await verseId(sourceKey);
    const seen = new Set<string>();
    for (const ref of references) {
      const hold = (reason: Quarantined["reason"]) =>
        quarantined.push({
          dataset: approved.id,
          sourceKey,
          rank: ref.rank,
          reference: ref.raw,
          reason,
        });
      if ("problem" in ref) {
        hold(ref.problem);
        continue;
      }
      if (!sourceVerseId) {
        hold("unknownSourceVerse");
        continue;
      }
      const { bookKey, chapter: number, verse: start, endVerse } = ref.target;
      const targetStartVerseId = await verseId(`${bookKey}.${number}.${start}`);
      if (!targetStartVerseId) {
        hold("unknownTargetVerse");
        continue;
      }
      const targetEndVerseId =
        endVerse === undefined
          ? targetStartVerseId
          : await verseId(`${bookKey}.${number}.${endVerse}`);
      if (!targetEndVerseId) {
        hold("unknownTargetEnd");
        continue;
      }
      const edge: Edge = {
        sourceVerseId,
        targetStartVerseId,
        targetEndVerseId,
        dataset: approved.id,
        relationType: "published",
        rank: ref.rank,
        ...(ref.score === undefined ? {} : { score: ref.score }),
      };
      const key = edgeKey(edge);
      if (seen.has(key)) {
        hold("duplicate");
        continue;
      }
      seen.add(key);
      edges.push(edge);
    }
  }

  // The hash covers what would be written, so a chapter is rewritten when its
  // content changes or when a reference now resolves differently.
  const contentHash = await sha256({
    parser: CROSS_REFERENCE_PARSER_VERSION,
    edges,
    quarantined,
  });
  const existing = await ctx.db
    .query("crossReferenceChapters")
    .withIndex("by_dataset_and_chapter", (q) =>
      q
        .eq("dataset", approved.id)
        .eq("bookKey", chapter.bookKey)
        .eq("number", chapter.chapter),
    )
    .unique();
  const counts = { edges: edges.length, quarantined: quarantined.length };
  if (existing?.contentHash === contentHash) {
    return { status: "unchanged" as const, ...counts };
  }

  const importId = await writeUnique(ctx, "crossReferenceChapters", existing, {
    dataset: approved.id,
    bookKey: chapter.bookKey,
    number: chapter.chapter,
    datasetVersion: chapter.datasetVersion,
    contentHash,
    ...counts,
    provenance: { sourceUrl: input.sourceUrl, retrievedAt: input.retrievedAt },
  });
  await syncEdges(ctx, importId, edges);

  const stale = await ctx.db
    .query("crossReferenceQuarantine")
    .withIndex("by_import", (q) => q.eq("importId", importId))
    .collect();
  for (const row of stale) await ctx.db.delete(row._id);
  for (const row of quarantined) {
    await ctx.db.insert("crossReferenceQuarantine", { ...row, importId });
  }

  return {
    status: existing ? ("updated" as const) : ("imported" as const),
    ...counts,
  };
}

/** Makes the chapter's stored edges match `edges`, touching only what changed. */
async function syncEdges(
  ctx: MutationCtx,
  importId: Id<"crossReferenceChapters">,
  edges: Edge[],
) {
  const stored = new Map<string, Doc<"crossReferences">>();
  const rows = await ctx.db
    .query("crossReferences")
    .withIndex("by_import", (q) => q.eq("importId", importId))
    .collect();
  for (const row of rows) stored.set(edgeKey(row), row);

  for (const edge of edges) {
    const key = edgeKey(edge);
    const row = stored.get(key);
    stored.delete(key);
    const value = { ...edge, importId };
    if (!row) {
      // Another chapter cannot hold this key: its source verse is in this one.
      await ctx.db.insert("crossReferences", value);
    } else if (row.rank !== edge.rank || row.score !== edge.score) {
      await ctx.db.replace(row._id, value);
    }
  }
  // References the dataset no longer lists, or that no longer resolve.
  for (const row of stored.values()) await ctx.db.delete(row._id);
}
