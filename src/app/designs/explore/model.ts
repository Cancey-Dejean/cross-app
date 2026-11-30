import { labelFor, referencesFrom, type VerseKey } from "../_shared/xref";

/** Center plus this many references at first; the plan bounds the first view to about 20 nodes. */
export const firstCount = 12;
export const step = 6;
export const maxDirect = 36;
/** References added when one result is expanded. */
export const hopCount = 4;

export type Item = {
  id: string;
  key: VerseKey;
  label: string;
  /** The node this one is linked from; null for the starting verse. */
  from: string | null;
  kind: "origin" | "published" | "computed";
  score: number | null;
};

export function buildItems(origin: VerseKey, shown: number, expanded: string[], computed: boolean) {
  const items: Item[] = [
    { id: origin, key: origin, label: labelFor(origin), from: null, kind: "origin", score: null },
  ];
  const seen = new Set([origin]);
  const add = (item: Item) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    items.push(item);
  };
  for (const r of referencesFrom(origin).slice(0, shown)) {
    add({ id: r.key, key: r.key, label: r.label, from: origin, kind: "published", score: r.score });
  }
  for (const parent of expanded) {
    const found = items.find((i) => i.id === parent);
    if (!found) continue;
    referencesFrom(found.key)
      .filter((r) => !seen.has(r.key))
      .slice(0, hopCount)
      .forEach((r) =>
        add({ id: r.key, key: r.key, label: r.label, from: parent, kind: "published", score: r.score }),
      );
  }
  // No similarity has been computed. This one placeholder shows how it would look.
  if (computed) {
    add({ id: "computed", key: "computed", label: "[Similar passage]", from: origin, kind: "computed", score: null });
  }
  return items;
}

/** Rings around the starting verse; expanded results fan outward from their parent. */
export function layout(items: Item[]) {
  const positions = new Map<string, { x: number; y: number }>();
  const angles = new Map<string, number>();
  const origin = items[0];
  positions.set(origin.id, { x: 0, y: 0 });
  const direct = items.filter((i) => i.from === origin.id);
  direct.forEach((item, index) => {
    const ring = Math.floor(index / firstCount);
    const inRing = Math.min(firstCount, direct.length - ring * firstCount);
    const angle = ((index % firstCount) / inRing) * Math.PI * 2 - Math.PI / 2 + ring * 0.26;
    angles.set(item.id, angle);
    positions.set(item.id, { x: Math.cos(angle) * (360 + ring * 230), y: Math.sin(angle) * (260 + ring * 170) });
  });
  const rings = Math.ceil(direct.length / firstCount);
  for (const parent of direct) {
    const children = items.filter((i) => i.from === parent.id);
    children.forEach((child, index) => {
      const angle = angles.get(parent.id)! + (index - (children.length - 1) / 2) * 0.2;
      positions.set(child.id, {
        x: Math.cos(angle) * (360 + rings * 270),
        y: Math.sin(angle) * (260 + rings * 210),
      });
    });
  }
  return positions;
}
