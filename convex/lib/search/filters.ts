/**
 * Search filters: one testament, one book, or both. Both retrieval channels
 * filter inside the index, so a filter never leaves a channel with fewer
 * candidates than it could have found.
 */
import { v, type Infer } from "convex/values";

import type { VectorScope } from "../embeddings/registry";
import { testament } from "../fields";
import { findBook } from "../ingest/books";

export const searchFilters = v.object({
  testament: v.optional(testament),
  /** A book code, such as `MRK`. */
  bookKey: v.optional(v.string()),
});

export type SearchFilters = Infer<typeof searchFilters>;

/** What both channels search within. A book decides its own testament. */
export type SearchScope = VectorScope;

export const searchScope = v.object({
  bookKey: v.optional(v.string()),
  testament: v.optional(testament),
});

/**
 * The narrowest scope the filters allow, or `null` when they contradict each
 * other, such as the Old Testament and Mark: then nothing can match.
 */
export function scopeOf(filters: SearchFilters): SearchScope | null {
  if (filters.bookKey === undefined) {
    return filters.testament === undefined ? {} : { testament: filters.testament };
  }
  const book = findBook(filters.bookKey);
  if (!book) throw new Error(`No book has the code "${filters.bookKey}"`);
  if (filters.testament !== undefined && filters.testament !== book.testament) {
    return null;
  }
  return { bookKey: book.key, testament: book.testament };
}
