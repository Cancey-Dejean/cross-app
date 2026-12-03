/**
 * Brings one chapter's passages in step with its stored verse text, in the
 * caller's transaction. Passages are derived: this rebuilds them from the
 * chapter layout, verse texts and verse mappings, and writes only what changed.
 */
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import * as writers from "../writers";
import { buildPassages, type Break, type PassageDraft, type Unit } from "./chunk";

async function unitsOf(ctx: MutationCtx, content: Doc<"chapterContents">) {
  const units: Unit[] = [];
  let pending: Break = "section";
  for (const block of content.blocks) {
    if (block.type === "heading" || block.type === "subtitle") {
      pending = "section";
      continue;
    }
    if (block.type === "lineBreak") {
      pending = pending ?? "paragraph";
      continue;
    }
    const row = await ctx.db
      .query("verseTexts")
      .withIndex("by_translation_and_sourceReference", (q) =>
        q
          .eq("translationId", content.translationId)
          .eq("sourceReference", block.sourceReference),
      )
      .unique();
    if (!row) throw new Error(`${block.sourceReference} has no stored verse text`);
    const mappings = await ctx.db
      .query("verseMappings")
      .withIndex("by_verseText_and_order", (q) => q.eq("verseTextId", row._id))
      .collect();
    const verses = [];
    for (const mapping of mappings) {
      const verse = await ctx.db.get(mapping.verseId);
      if (verse) verses.push({ id: verse._id, key: verse.key });
    }
    units.push({
      sourceReference: row.sourceReference,
      text: row.text,
      verses,
      breakBefore: pending,
    });
    pending = null;
  }
  return units;
}

function same(row: Doc<"passages">, draft: PassageDraft) {
  return (
    row.kind === draft.kind &&
    row.startVerseKey === draft.startVerseKey &&
    row.endVerseKey === draft.endVerseKey &&
    row.verseIds.join() === draft.verseIds.join() &&
    row.searchText === draft.searchText &&
    row.contentHash === draft.contentHash &&
    row.chunkingVersion === draft.chunkingVersion
  );
}

/** Deletes a passage and every vector made from it, for any model. */
async function removePassage(ctx: MutationCtx, id: Id<"passages">) {
  const vectors = await ctx.db
    .query("embeddings_1536")
    .withIndex("by_passage_and_model", (q) => q.eq("passageId", id))
    .collect();
  for (const vector of vectors) await ctx.db.delete(vector._id);
  await ctx.db.delete(id);
}

export async function syncChapterPassages(
  ctx: MutationCtx,
  translationId: Id<"translations">,
  bookKey: string,
  number: number,
) {
  const content = await ctx.db
    .query("chapterContents")
    .withIndex("by_translation_and_chapter", (q) =>
      q.eq("translationId", translationId).eq("bookKey", bookKey).eq("number", number),
    )
    .unique();
  if (!content) throw new Error(`Chapter ${bookKey}.${number} is not stored`);
  const drafts = await buildPassages(await unitsOf(ctx, content));

  // Keys start with the chapter's references. "/" follows "." in order.
  const prefix = `${bookKey}.${number}`;
  const stored = await ctx.db
    .query("passages")
    .withIndex("by_translation_and_key", (q) =>
      q
        .eq("translationId", translationId)
        .gte("key", `${prefix}.`)
        .lt("key", `${prefix}/`),
    )
    .collect();
  const byKey = new Map(stored.map((row) => [row.key, row]));

  const counts = { written: 0, unchanged: 0, removed: 0 };
  for (const draft of drafts) {
    const row = byKey.get(draft.key);
    byKey.delete(draft.key);
    if (row && same(row, draft)) {
      counts.unchanged++;
      continue;
    }
    await writers.upsertPassage(ctx, { ...draft, translationId });
    counts.written++;
  }
  for (const row of byKey.values()) {
    await removePassage(ctx, row._id);
    counts.removed++;
  }
  return counts;
}
