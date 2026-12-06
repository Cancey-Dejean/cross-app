// The cross-reference graph from the committed fixtures (Leviticus 11,
// Deuteronomy 14 and Mark 7), over the six scripture fixtures in both
// translations. References into other chapters do not resolve, so Leviticus
// 11:2 has 14 of its 20.
import { describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { directCount, GRAPH, MAX_NODES, nodeId, verseLabel } from "../../convex/lib/explore";
import { exploreHref } from "../../convex/lib/links";
import { edgeLook, itemsOf, layout, nextItem, type Item } from "../../src/components/explore/model";
import { CROSS_REFERENCE_FIXTURES, crossReferenceFixture, loadedBackend, RETRIEVED_AT } from "./fixtures";
import type { Backend } from "./seed";

async function backend() {
  const t = await loadedBackend();
  for (const name of CROSS_REFERENCE_FIXTURES) {
    await t.mutation(internal.crossReferences.chapter, crossReferenceFixture(name));
  }
  return t;
}

async function graph(t: Backend, verseKey: string, shown?: number, expanded?: string[]) {
  const answer = await t.query(api.explore.graph, { verseKey, shown, expanded });
  if (answer.status !== "ok") throw new Error(answer.status);
  return answer;
}

// Leviticus 11:2's resolved references, in the dataset's order.
const LEVITICUS_11_2 = [
  "Leviticus 11:11",
  "Leviticus 11:34",
  "Leviticus 11:9",
  "Leviticus 11:4",
  "Romans 14:14–15",
  "Leviticus 11:39",
  "Mark 7:15–19",
  "Deuteronomy 14:3–21",
  "Leviticus 11:13",
  "Leviticus 11:21",
  "Romans 14:2–3",
  "Acts 10:12–14",
  "Leviticus 11:29",
  "Leviticus 11:41–44",
];

describe("the graph from one verse", () => {
  test("starts with the first 12 references in the dataset's order", async () => {
    const t = await backend();
    const answer = await graph(t, "LEV.11.2");
    expect(answer.origin).toEqual({
      id: "LEV.11.2",
      span: { start: "LEV.11.2", end: "LEV.11.2" },
      label: "Leviticus 11:2",
      from: null,
    });
    expect(answer.nodes.map((node) => node.label)).toEqual(LEVITICUS_11_2.slice(0, GRAPH.first));
    expect(answer).toMatchObject({ total: 14, shown: 12 });
    expect(answer.nodes.every((node) => node.from === "LEV.11.2")).toBe(true);
    expect(answer.nodes[6]).toMatchObject({
      id: "MRK.7.15-MRK.7.19",
      span: { start: "MRK.7.15", end: "MRK.7.19" },
    });
    expect(JSON.stringify(answer)).not.toMatch(/score|rank/i);
  });

  test("shows more on request, up to all there are", async () => {
    const t = await backend();
    const more = await graph(t, "LEV.11.2", GRAPH.first + GRAPH.step);
    expect(more.nodes.map((node) => node.label)).toEqual(LEVITICUS_11_2);
    expect(more.shown).toBe(14);
  });

  test.each([
    [undefined, 12],
    [-5, 12],
    [12.5, 12],
    [1000, 14],
  ])("bounds a request for %s references to %i", async (shown, expected) => {
    const t = await backend();
    expect((await graph(t, "LEV.11.2", shown)).shown).toBe(expected);
  });

  test("carries the approved credit and the chapters' retrieval date", async () => {
    const t = await backend();
    expect((await graph(t, "LEV.11.2")).credit).toMatchObject({
      name: "Bible Cross References",
      license: "CC BY 4.0",
      retrievedFrom: RETRIEVED_AT,
      retrievedTo: RETRIEVED_AT,
    });
  });

  test("is empty, with no credit, for a verse whose references are all elsewhere", async () => {
    const t = await backend();
    expect(await graph(t, "MRK.7.21")).toMatchObject({ nodes: [], total: 0, shown: 0, credit: null });
  });

  test.each(["MRK.7.99", "XYZ.1.1", "MRK.7", "not a key", "mrk.7.19"])(
    "refuses %s",
    async (verseKey) => {
      const t = await backend();
      expect(await t.query(api.explore.graph, { verseKey })).toEqual({ status: "not-found" });
      expect(await t.query(api.explore.origin, { verseKey })).toBeNull();
    },
  );

  test("names the starting verse for the page", async () => {
    const t = await backend();
    expect(await t.query(api.explore.origin, { verseKey: "MRK.7.19" })).toEqual({
      key: "MRK.7.19",
      label: "Mark 7:19",
    });
  });
});

describe("expanding a reference", () => {
  test("adds up to 4 of its references that are not already shown, from all its verses", async () => {
    const t = await backend();
    const answer = await graph(t, "LEV.11.2", undefined, ["MRK.7.15-MRK.7.19"]);
    const children = answer.nodes.filter((node) => node.from === "MRK.7.15-MRK.7.19");
    // Mark 7:15–19 also lists Romans 14:1–12 (overlaps Romans 14:2–3, shown)
    // and Mark 7:18–23 (overlaps the passage itself).
    expect(children.map((node) => node.label)).toEqual([
      "Leviticus 11:42–47",
      "Romans 14:17",
      "Acts 10:15",
      "Acts 10:28",
    ]);
    expect(answer.nodes.find((node) => node.id === "MRK.7.15-MRK.7.19")!.expansion).toEqual({
      status: "ok",
      added: 4,
    });
    expect(answer.credit).not.toBeNull();
  });

  test("never repeats a verse already in the graph", async () => {
    const t = await backend();
    // With all 14 shown, Leviticus 11:42–47 overlaps Leviticus 11:41–44, and
    // Acts 10:14–16 overlaps Acts 10:15, kept before it.
    const answer = await graph(t, "LEV.11.2", 18, ["MRK.7.15-MRK.7.19"]);
    expect(answer.nodes.filter((node) => node.from === "MRK.7.15-MRK.7.19").map((node) => node.label))
      .toEqual(["Romans 14:17", "Acts 10:15", "Acts 10:28"]);
    const ids = answer.nodes.map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("says why a passage over 10 verses is not expanded", async () => {
    const t = await backend();
    const answer = await graph(t, "LEV.11.2", undefined, ["DEU.14.3-DEU.14.21"]);
    expect(answer.nodes.find((node) => node.id === "DEU.14.3-DEU.14.21")!.expansion).toEqual({
      status: "too-long",
      limit: 10,
    });
    expect(answer.nodes).toHaveLength(GRAPH.first);
  });

  test("goes one hop only and ignores what is not shown", async () => {
    const t = await backend();
    const answer = await graph(t, "LEV.11.2", undefined, [
      "MRK.7.15-MRK.7.19",
      // A reference added by the expansion, one not shown, and nonsense.
      "ACT.10.28",
      "LEV.11.29",
      "nonsense",
      "MRK.7.15-MRK.7.19",
    ]);
    expect(answer.nodes).toHaveLength(GRAPH.first + 4);
    expect(answer.nodes.filter((node) => node.expansion)).toHaveLength(1);
  });

  test(`expands at most ${GRAPH.maxExpanded} references`, async () => {
    const t = await backend();
    const all = (await graph(t, "LEV.11.2")).nodes.map((node) => node.id);
    const answer = await graph(t, "LEV.11.2", undefined, all);
    const expanded = answer.nodes.filter((node) => node.expansion);
    expect(expanded.map((node) => node.id)).toEqual(all.slice(0, GRAPH.maxExpanded));
    expect(answer.nodes.length).toBeLessThanOrEqual(MAX_NODES);
  });
});

describe("a node's text", () => {
  test("is the stored text, from the translation with the most of its verses", async () => {
    const t = await backend();
    const hit = await t.query(api.explore.passage, { span: { start: "MRK.7.15", end: "MRK.7.16" } });
    // The BSB leaves Mark 7:16 out; the WEB has both.
    expect(hit).toMatchObject({
      label: "Mark 7:15–16",
      translation: { shortName: "WEB" },
      href: "/bible/web/mark/7#verse-15",
    });
  });

  test.each([
    ["MRK.7.2", "MRK.7.1"],
    ["MRK.7.1", "ACT.10.1"],
    ["XYZ.1.1", "XYZ.1.1"],
  ])("is null for %s to %s", async (start, end) => {
    const t = await backend();
    expect(await t.query(api.explore.passage, { span: { start, end } })).toBeNull();
  });
});

describe("drawing the graph", () => {
  test("puts every node in its own place, the starting verse at the center", async () => {
    const t = await backend();
    const items = itemsOf(await graph(t, "LEV.11.2", 18, ["MRK.7.15-MRK.7.19"]));
    const positions = layout(items);
    expect(positions.get("LEV.11.2")).toEqual({ x: 0, y: 0 });
    const places = items.map((item) => JSON.stringify(positions.get(item.id)));
    expect(new Set(places).size).toBe(items.length);
    expect(items.map((item) => item.kind)).toEqual([
      "origin",
      ...items.slice(1).map(() => "published"),
    ]);
  });

  test("draws computed similarity dashed and labeled, published references solid", () => {
    expect(edgeLook("published", false)).toMatchObject({
      label: undefined,
      style: { strokeDasharray: undefined },
    });
    expect(edgeLook("computed", false)).toMatchObject({
      label: "computed similarity",
      style: { strokeDasharray: "8 6" },
    });
  });

  test("moves between nodes by arrow key in the list's order, stopping at the ends", () => {
    const items = ["A", "B", "C"].map(
      (id): Item => ({ id, span: { start: id, end: id }, label: id, from: id === "A" ? null : "A", kind: "published" }),
    );
    const to = (id: string, key: string) => nextItem(items, id, key)?.id;
    expect(to("A", "ArrowRight")).toBe("B");
    expect(to("A", "ArrowDown")).toBe("B");
    expect(to("C", "ArrowLeft")).toBe("B");
    expect(to("C", "ArrowUp")).toBe("B");
    expect(to("B", "Home")).toBe("A");
    expect(to("B", "End")).toBe("C");
    expect(to("C", "ArrowRight")).toBeUndefined();
    expect(to("A", "ArrowLeft")).toBeUndefined();
    expect(to("A", "Home")).toBeUndefined();
    expect(to("B", "Enter")).toBeUndefined();
    expect(to("Z", "ArrowRight")).toBeUndefined();
  });

  test("names nodes, links and bounds", () => {
    expect(nodeId({ start: "MRK.7.19", end: "MRK.7.19" })).toBe("MRK.7.19");
    expect(nodeId({ start: "MRK.7.15", end: "MRK.7.19" })).toBe("MRK.7.15-MRK.7.19");
    expect(verseLabel("PSA.3.1")).toBe("Psalms 3:1");
    expect(verseLabel("XYZ.1.1")).toBeNull();
    expect(exploreHref("MRK.7.19")).toBe("/explore/MRK.7.19");
    expect(directCount(30, 20)).toBe(20);
    expect(directCount(40, 100)).toBe(GRAPH.maxDirect);
    expect(MAX_NODES).toBe(69);
  });
});
