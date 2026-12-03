/**
 * Turns a parsed reference into the canonical verses it covers, or says why it
 * cannot: a chapter or verse past the end of the book, or a passage too long to
 * show as one result. Canonical verses exist when any approved translation has
 * them, so a verse one translation leaves out (such as Mark 7:16 in the BSB)
 * still resolves; showing which translation has it is the results' job.
 */
import type { Id } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { findBook } from "../ingest/books";
import { formatReference, type Reference } from "./reference";

/** The most verses one reference may cover. Psalm 119 has 176. */
export const MAX_VERSES = 200;

export type Resolved =
  | {
      ok: true;
      label: string;
      reference: Reference;
      verses: { id: Id<"verses">; key: string }[];
    }
  | { ok: false; label: string; message: string };

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

export async function resolveReference(
  ctx: QueryCtx,
  reference: Reference,
): Promise<Resolved> {
  const { bookKey, start, end } = reference;
  const title = findBook(bookKey)!.title;
  const label = formatReference(reference);
  const fail = (message: string): Resolved => ({ ok: false, label, message });

  const book = await ctx.db
    .query("books")
    .withIndex("by_key", (q) => q.eq("key", bookKey))
    .unique();
  const chapters = book
    ? await ctx.db
        .query("chapters")
        .withIndex("by_book_and_number", (q) => q.eq("bookId", book._id))
        .collect()
    : [];
  if (!chapters.length) return fail(`${title} is not available yet`);
  const lastChapter = Math.max(...chapters.map((c) => c.number));
  if (end.chapter > lastChapter) {
    return fail(`${title} has ${plural(lastChapter, "chapter")}`);
  }

  const verses: { id: Id<"verses">; key: string }[] = [];
  for (let number = start.chapter; number <= end.chapter; number++) {
    const chapter = chapters.find((c) => c.number === number);
    if (!chapter) return fail(`${title} ${number} is not available yet`);
    const rows = await ctx.db
      .query("verses")
      .withIndex("by_chapter_and_order", (q) => q.eq("chapterId", chapter._id))
      .collect();
    const lastVerse = Math.max(...rows.map((row) => Number(row.label)));
    for (const bound of [start, end]) {
      if (bound.chapter === number && bound.verse !== undefined && bound.verse > lastVerse) {
        return fail(`${title} ${number} has ${plural(lastVerse, "verse")}`);
      }
    }
    const from = number === start.chapter ? (start.verse ?? 1) : 1;
    const to = number === end.chapter ? (end.verse ?? Infinity) : Infinity;
    for (const row of rows) {
      const verse = Number(row.label);
      if (verse >= from && verse <= to) verses.push({ id: row._id, key: row.key });
    }
    if (verses.length > MAX_VERSES) {
      return fail(`Ask for ${MAX_VERSES} verses or fewer at a time`);
    }
  }
  if (!verses.length) return fail(`No translation here has ${label}`);
  return { ok: true, label, reference, verses };
}
