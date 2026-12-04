/**
 * The cross-reference graph's bounds and node identities (plan section 9,
 * "Graph explorer"; docs/decisions/0012). Pure, so the browser can import it.
 */

import { findBook } from "./ingest/books";
import { formatReference } from "./search/reference";

/**
 * The first view, "Show more", the most direct references, and one hop:
 * references added from one direct reference, and how many may be expanded.
 * At most 1 + 36 + 8 × 4 = 69 nodes.
 */
export const GRAPH = {
  first: 12,
  step: 6,
  maxDirect: 36,
  perHop: 4,
  maxExpanded: 8,
} as const;

/** The most nodes one graph can hold. */
export const MAX_NODES = 1 + GRAPH.maxDirect + GRAPH.maxExpanded * GRAPH.perHop;

/** A node's id: `MRK.7.19` for one verse, `MRK.7.15-MRK.7.19` for a range. */
export function nodeId(span: { start: string; end: string }) {
  return span.start === span.end ? span.start : `${span.start}-${span.end}`;
}

/** How many direct references to show: at least the first view, at most `maxDirect` or all there are. */
export function directCount(requested: number | undefined, total: number) {
  const wanted = Number.isInteger(requested) ? requested! : GRAPH.first;
  const bounded = Math.min(Math.max(wanted, GRAPH.first), GRAPH.maxDirect);
  return Math.min(bounded, total);
}

/** `MRK.7.18` as `Mark 7:18`, or `null` if it is not a canonical verse key. */
export function verseLabel(key: string) {
  const match = /^([1-3A-Z]{3})\.([1-9]\d{0,2})\.([1-9]\d{0,2})$/.exec(key);
  if (!match || !findBook(match[1])) return null;
  const point = { chapter: Number(match[2]), verse: Number(match[3]) };
  return formatReference({ bookKey: match[1], start: point, end: point });
}
