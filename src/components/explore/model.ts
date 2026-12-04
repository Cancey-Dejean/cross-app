/**
 * What the graph draws, from the server's graph. Positions are UI state, not
 * facts about scripture. Pure, so it can be tested without a browser.
 */
import type { Expansion, Graph } from "../../../convex/explore";
import { GRAPH } from "../../../convex/lib/explore";

/**
 * `computed` is for similarity a model computed. None is computed yet; it is
 * drawn apart from published references wherever it appears (plan section 9).
 */
export type Kind = "origin" | "published" | "computed";

export type Item = {
  id: string;
  span: { start: string; end: string };
  label: string;
  /** The node this one is linked from; `null` for the starting verse. */
  from: string | null;
  kind: Kind;
  expansion?: Expansion;
};

/** The starting verse first, then the links in the server's order. */
export function itemsOf(graph: Extract<Graph, { status: "ok" }>): Item[] {
  return [
    { ...graph.origin, kind: "origin" },
    ...graph.nodes.map((node) => ({ ...node, kind: "published" as const })),
  ];
}

/** Rings around the starting verse; expanded references fan out from their parent. */
export function layout(items: readonly Item[]) {
  const positions = new Map<string, { x: number; y: number }>();
  const angles = new Map<string, number>();
  const origin = items[0];
  positions.set(origin.id, { x: 0, y: 0 });
  const perRing = GRAPH.first;
  const direct = items.filter((item) => item.from === origin.id);
  direct.forEach((item, index) => {
    const ring = Math.floor(index / perRing);
    const inRing = Math.min(perRing, direct.length - ring * perRing);
    const angle = ((index % perRing) / inRing) * Math.PI * 2 - Math.PI / 2 + ring * 0.26;
    angles.set(item.id, angle);
    positions.set(item.id, {
      x: Math.cos(angle) * (360 + ring * 230),
      y: Math.sin(angle) * (260 + ring * 170),
    });
  });
  const rings = Math.ceil(direct.length / perRing);
  for (const parent of direct) {
    const children = items.filter((item) => item.from === parent.id);
    children.forEach((child, index) => {
      // Wide enough apart that neighbors don't overlap, even below or above the center.
      const angle = angles.get(parent.id)! + (index - (children.length - 1) / 2) * 0.38;
      positions.set(child.id, {
        x: Math.cos(angle) * (360 + rings * 270),
        y: Math.sin(angle) * (260 + rings * 210),
      });
    });
  }
  return positions;
}

/**
 * The node an arrow key moves to: the list's order, so the graph and the list
 * agree. Right and Down go forward, Left and Up back, Home and End to the ends.
 * `undefined` for any other key, or at an end.
 */
export function nextItem(items: readonly Item[], id: string, key: string): Item | undefined {
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return undefined;
  const target =
    key === "ArrowRight" || key === "ArrowDown"
      ? index + 1
      : key === "ArrowLeft" || key === "ArrowUp"
        ? index - 1
        : key === "Home"
          ? 0
          : key === "End"
            ? items.length - 1
            : -1;
  return target === index ? undefined : items[target];
}

/** Line style: solid for published, dashed and labeled for computed; never color alone. */
export function edgeLook(kind: Kind, active: boolean) {
  const computed = kind === "computed";
  return {
    label: computed ? "computed similarity" : undefined,
    style: {
      stroke: active ? "var(--primary)" : "var(--input)",
      strokeWidth: active ? 3 : 1.5,
      strokeDasharray: computed ? "8 6" : undefined,
    },
  };
}

/** The words under a node's reference. */
export function kindLabel(kind: Kind) {
  return kind === "origin" ? "Starting verse" : kind === "computed" ? "Computed similarity" : "Published";
}
