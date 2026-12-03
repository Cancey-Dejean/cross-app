/**
 * Overlap deduplication (plan section 8, step 6). Passages overlap: a verse
 * sits inside the contextual passages around it, and neighbouring contextual
 * passages share verses. Showing all of them would fill a page with the same
 * words, so a passage is kept only if it shares no canonical verse with a
 * better-ranked one. Comparing canonical verses, not keys, also catches the
 * same verses in another translation.
 */

export type Deduplicated<Item> = Item & {
  /** Lower-ranked passages left out because they overlap this one. */
  absorbed: Item[];
};

/** Keeps `items` in order, minus any that overlap an item kept before them. */
export function deduplicate<Item extends { verseIds: readonly string[] }>(
  items: readonly Item[],
): Deduplicated<Item>[] {
  const kept: Deduplicated<Item>[] = [];
  const owner = new Map<string, Deduplicated<Item>>();
  for (const item of items) {
    const overlapping = item.verseIds.map((id) => owner.get(id)).find(Boolean);
    if (overlapping) {
      overlapping.absorbed.push(item);
      continue;
    }
    const entry = { ...item, absorbed: [] };
    kept.push(entry);
    for (const id of item.verseIds) owner.set(id, entry);
  }
  return kept;
}
