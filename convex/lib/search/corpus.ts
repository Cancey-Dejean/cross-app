/**
 * The translation search reads (ADR 0004): its passages have keyword search
 * text and vectors. Other translations are shown through canonical verses.
 */
export const SEARCH_TRANSLATION = "BSB";

/**
 * The passage kinds that get vectors: all of them (owner's decision,
 * 2026-12-03). A model must cover these before it can serve search.
 */
export const SEARCH_KINDS = ["verse", "context"] as const;

/** Convex full-text search reads at most 16 terms of a query. */
export const MAX_KEYWORD_TERMS = 16;

/**
 * The words keyword search receives: the first 16 of the normalized query. The
 * vector channel still embeds the whole query.
 */
export function keywordText(text: string) {
  return text.split(" ").slice(0, MAX_KEYWORD_TERMS).join(" ");
}
