/**
 * The book and testament a passage belongs to, stored on passages and vectors
 * so search can filter on them. A passage never crosses a chapter, so all its
 * verses share one book.
 */
import type { Doc, Id } from "../../_generated/dataModel";
import type { MutationCtx } from "../../_generated/server";
import { requireDoc } from "../require";

export type PassageBook = Pick<Doc<"books">, "testament"> & { bookKey: string };

export async function bookOfVerses(
  ctx: MutationCtx,
  verseIds: readonly Id<"verses">[],
): Promise<PassageBook> {
  const verses = await Promise.all(verseIds.map((id) => requireDoc(ctx, id)));
  if (!verses.length) throw new Error("A passage needs at least one verse");
  if (new Set(verses.map((verse) => verse.bookId)).size > 1) {
    throw new Error("A passage's verses must all be in one book");
  }
  const book = await requireDoc(ctx, verses[0].bookId);
  return { bookKey: book.key, testament: book.testament };
}

/** The stored book, or the book of its verses for rows written before P4.2. */
export async function bookOfPassage(
  ctx: MutationCtx,
  passage: Doc<"passages">,
): Promise<PassageBook> {
  const { bookKey, testament } = passage;
  if (bookKey !== undefined && testament !== undefined) return { bookKey, testament };
  return await bookOfVerses(ctx, passage.verseIds);
}
