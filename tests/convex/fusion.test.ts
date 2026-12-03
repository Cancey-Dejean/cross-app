// Rank fusion and overlap deduplication. Pure functions: no database. The ids
// and verses are placeholders.
import { describe, expect, test } from "vitest";

import { deduplicate } from "../../convex/lib/search/deduplicate";
import { fuse, RANKING } from "../../convex/lib/search/rankFusion";

describe("reciprocal rank fusion", () => {
  test("adds weight / (60 + rank) from each list that found a passage", () => {
    const fused = fuse({ keyword: ["a", "b"], vector: ["b", "c"] });
    expect(fused).toEqual([
      { id: "b", score: 1 / 62 + 1 / 61, ranks: { keyword: 2, vector: 1 } },
      { id: "a", score: 1 / 61, ranks: { keyword: 1 } },
      { id: "c", score: 1 / 62, ranks: { vector: 2 } },
    ]);
  });

  test("uses the configured weights and k", () => {
    const config = { version: "test", k: 10, weights: { keyword: 1, vector: 3 } };
    const fused = fuse({ keyword: ["a"], vector: ["b"] }, config);
    expect(fused.map((entry) => [entry.id, entry.score])).toEqual([
      ["b", 3 / 11],
      ["a", 1 / 11],
    ]);
  });

  test("counts a repeated passage at its first rank only", () => {
    expect(fuse({ keyword: ["a", "a"] })).toEqual([
      { id: "a", score: 1 / 61, ranks: { keyword: 1 } },
    ]);
  });

  test("breaks ties by the better rank, then keyword, then id", () => {
    // `x` and `y` tie on score and rank; `y` was found by keyword.
    expect(fuse({ keyword: ["p", "y"], vector: ["q", "x"] }).map((e) => e.id)).toEqual([
      "p",
      "q",
      "y",
      "x",
    ]);
    expect(fuse({ vector: ["b"], keyword: [] }).map((e) => e.id)).toEqual(["b"]);
    expect(fuse({ keyword: ["n"], vector: ["m"] }).map((e) => e.id)).toEqual(["n", "m"]);
  });

  test("with one list, keeps its order", () => {
    const ids = ["c", "a", "b"];
    expect(fuse({ keyword: ids }).map((entry) => entry.id)).toEqual(ids);
  });

  test("starts from equal weights and k = 60", () => {
    expect(RANKING).toMatchObject({ k: 60, weights: { keyword: 1, vector: 1 } });
  });
});

describe("overlap deduplication", () => {
  const item = (key: string, ...verseIds: string[]) => ({ key, verseIds });

  test("keeps the better-ranked of overlapping passages", () => {
    const kept = deduplicate([
      item("verse 2", "v2"),
      item("verses 1-3", "v1", "v2", "v3"),
      item("verse 5", "v5"),
      item("verses 3-5", "v3", "v4", "v5"),
    ]);
    expect(kept.map((entry) => entry.key)).toEqual(["verse 2", "verse 5"]);
    expect(kept[0].absorbed.map((entry) => entry.key)).toEqual(["verses 1-3"]);
    expect(kept[1].absorbed.map((entry) => entry.key)).toEqual(["verses 3-5"]);
  });

  test("a context ranked first absorbs the verses inside it", () => {
    const kept = deduplicate([
      item("verses 1-3", "v1", "v2", "v3"),
      item("verse 3", "v3"),
      item("verse 4", "v4"),
    ]);
    expect(kept.map((entry) => entry.key)).toEqual(["verses 1-3", "verse 4"]);
    expect(kept[0].absorbed.map((entry) => entry.key)).toEqual(["verse 3"]);
  });

  test("the same verses under another key count as a duplicate", () => {
    const kept = deduplicate([item("one translation", "v1"), item("another", "v1")]);
    expect(kept.map((entry) => entry.key)).toEqual(["one translation"]);
  });

  test("keeps passages that do not overlap, in order", () => {
    const items = [item("c", "v3"), item("a", "v1"), item("b", "v2")];
    expect(deduplicate(items).map((entry) => entry.key)).toEqual(["c", "a", "b"]);
  });
});
