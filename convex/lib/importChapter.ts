/**
 * Writes one source chapter in the caller's transaction: all of it or nothing.
 * Re-running with the same content writes nothing.
 */
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { requireApproved } from "./ingest/allowlist";
import { canonicalOrder, findBook } from "./ingest/books";
import { sha256 } from "./ingest/hash";
import { PARSER_VERSION, PayloadError, parseChapter } from "./ingest/parse";
import {
  mappingFor,
  parseCanonicalKey,
  reviewedExceptions,
  type MappingException,
} from "./ingest/versification";
import * as writers from "./writers";

export type ImportInput = {
  translationCode: string;
  /** The raw response body, exactly as retrieved. */
  payload: string;
  sourceUrl: string;
  retrievedAt: number;
};

export async function importChapter(
  ctx: MutationCtx,
  input: ImportInput,
  exceptions: readonly MappingException[] = reviewedExceptions,
) {
  const approved = requireApproved(input.translationCode);
  const chapter = parseChapter(JSON.parse(input.payload));
  if (chapter.translationCode !== approved.code) {
    throw new PayloadError(
      `payload is "${chapter.translationCode}", expected "${approved.code}"`,
    );
  }
  // A different license address means the reviewed terms may have changed.
  if (chapter.licenseUrl !== approved.licenseUrl) {
    throw new PayloadError(
      `license address "${chapter.licenseUrl}" differs from the reviewed one`,
    );
  }

  const translation = await ctx.db
    .query("translations")
    .withIndex("by_code", (q) => q.eq("code", approved.code))
    .unique();
  if (!translation?.enabled || translation.rightsReview.status !== "approved") {
    throw new Error(
      `Translation "${approved.code}" has no recorded approval; run rights:approve`,
    );
  }
  const translationId = translation._id;

  const mappings = chapter.verses.map((verse) => ({
    verse,
    targets: mappingFor(approved.code, verse.sourceReference, exceptions),
  }));
  const contentHash = await sha256({
    parser: PARSER_VERSION,
    chapter,
    mappings: mappings.map((m) => m.targets),
  });

  const existing = await ctx.db
    .query("chapterContents")
    .withIndex("by_translation_and_chapter", (q) =>
      q
        .eq("translationId", translationId)
        .eq("bookKey", chapter.bookKey)
        .eq("number", chapter.chapter),
    )
    .unique();
  if (existing?.contentHash === contentHash) {
    return { status: "unchanged" as const, verses: chapter.verses.length };
  }

  const verseIds = new Map<string, Id<"verses">>();
  async function canonicalVerse(key: string) {
    const known = verseIds.get(key);
    if (known) return known;
    const parts = parseCanonicalKey(key);
    const book = findBook(parts.bookKey);
    if (!book) throw new PayloadError(`unknown book in mapping "${key}"`);
    const bookId = await writers.upsertBook(ctx, book);
    const chapterId = await writers.upsertChapter(ctx, {
      bookId,
      number: parts.chapter,
    });
    const id = await writers.upsertVerse(ctx, {
      key,
      bookId,
      chapterId,
      label: String(parts.verse),
      order: canonicalOrder(book.order, parts.chapter, parts.verse),
    });
    verseIds.set(key, id);
    return id;
  }

  const provenance = {
    sourceUrl: input.sourceUrl,
    retrievedAt: input.retrievedAt,
  };
  const kept = new Set<Id<"verseTexts">>();

  for (const { verse, targets } of mappings) {
    const verseTextId = await writers.upsertVerseText(ctx, {
      translationId,
      sourceReference: verse.sourceReference,
      text: verse.text,
      segments: verse.segments,
      contentHash: await sha256([verse.sourceReference, verse.segments]),
      provenance,
    });
    kept.add(verseTextId);

    const wanted = new Set<Id<"verses">>();
    for (const [order, target] of targets.entries()) {
      const verseId = await canonicalVerse(target.canonicalKey);
      wanted.add(verseId);
      await writers.upsertVerseMapping(ctx, {
        verseId,
        verseTextId,
        type: target.type,
        order,
      });
    }
    await removeMappings(ctx, verseTextId, wanted);
  }

  // Verses the source no longer has in this chapter. "/" follows "." in order.
  const prefix = `${chapter.bookKey}.${chapter.chapter}`;
  const stored = await ctx.db
    .query("verseTexts")
    .withIndex("by_translation_and_sourceReference", (q) =>
      q
        .eq("translationId", translationId)
        .gte("sourceReference", `${prefix}.`)
        .lt("sourceReference", `${prefix}/`),
    )
    .collect();
  for (const row of stored) {
    if (kept.has(row._id)) continue;
    await removeMappings(ctx, row._id, new Set());
    await ctx.db.delete(row._id);
  }

  await writers.addTranslationChapter(ctx, {
    translationId,
    bookKey: chapter.bookKey,
    bookOrder: findBook(chapter.bookKey)!.order,
    chapter: chapter.chapter,
  });
  await writers.upsertChapterContent(ctx, {
    translationId,
    bookKey: chapter.bookKey,
    number: chapter.chapter,
    bookName: chapter.bookName,
    blocks: chapter.blocks,
    footnotes: chapter.footnotes,
    ...(chapter.wordlessVerses
      ? { wordlessVerses: chapter.wordlessVerses }
      : {}),
    contentHash,
    provenance,
  });
  return {
    status: existing ? ("updated" as const) : ("imported" as const),
    verses: chapter.verses.length,
  };
}

async function removeMappings(
  ctx: MutationCtx,
  verseTextId: Id<"verseTexts">,
  keep: Set<Id<"verses">>,
) {
  const mappings = await ctx.db
    .query("verseMappings")
    .withIndex("by_verseText_and_order", (q) => q.eq("verseTextId", verseTextId))
    .collect();
  for (const mapping of mappings) {
    if (!keep.has(mapping.verseId)) await ctx.db.delete(mapping._id);
  }
}
