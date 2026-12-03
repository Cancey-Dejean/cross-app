// The passage chunker on its own. Units here are synthetic placeholders, not
// scripture; real chapters are covered in passages.test.ts.
import { describe, expect, test } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";
import {
  buildPassages,
  CHUNKING_VERSION,
  chunkUnits,
  LIMITS,
  type Break,
  type Unit,
} from "../../convex/lib/passages/chunk";

function unit(verse: number, breakBefore: Break = null, keys = [`TST.1.${verse}`]): Unit {
  return {
    sourceReference: `TST.1.${verse}`,
    text: `synthetic ${verse}`,
    verses: keys.map((key) => ({ id: `id-${key}` as Id<"verses">, key })),
    breakBefore,
  };
}

/**
 * A chapter from a layout: each number is a paragraph's length, "|" starts a
 * new section. The chapter starts a section.
 */
function chapter(layout: (number | "|")[]) {
  const units: Unit[] = [];
  let next: Break = "section";
  for (const part of layout) {
    if (part === "|") {
      next = "section";
      continue;
    }
    for (let i = 0; i < part; i++) {
      units.push(unit(units.length + 1, i === 0 ? next ?? "paragraph" : null));
      next = null;
    }
  }
  return units;
}

/** Context passages as verse-number ranges, such as "1-8". */
function contexts(units: Unit[]) {
  return chunkUnits(units)
    .filter((chunk) => chunk.kind === "context")
    .map(({ units: run }) => {
      const number = (u: Unit) => u.sourceReference.split(".")[2];
      return `${number(run[0])}-${number(run[run.length - 1])}`;
    });
}

describe("determinism", () => {
  test("the same chapter gives the same passages, keys and hashes", async () => {
    const units = chapter([2, 2, 1, 2, 1, 5, "|", 3, 12]);
    const first = await buildPassages(units);
    const again = await buildPassages(structuredClone(units));
    expect(again).toEqual(first);
    expect(new Set(first.map((p) => p.key)).size).toBe(first.length);
  });

  test("keys come from the translation's references", async () => {
    const passages = await buildPassages(chapter([3]));
    expect(passages.map((p) => [p.kind, p.key])).toEqual([
      ["verse", "TST.1.1"],
      ["verse", "TST.1.2"],
      ["verse", "TST.1.3"],
      ["context", "TST.1.1-TST.1.3"],
    ]);
    expect(passages.every((p) => p.chunkingVersion === CHUNKING_VERSION)).toBe(true);
  });

  test("the hash follows the text only", async () => {
    const units = chapter([3]);
    const [before] = await buildPassages(units);
    const [moved] = await buildPassages([unit(1, "section", ["TST.1.9"]), ...units.slice(1)]);
    const [edited] = await buildPassages([{ ...units[0], text: "synthetic edit" }, ...units.slice(1)]);
    expect(moved.contentHash).toBe(before.contentHash);
    expect(edited.contentHash).not.toBe(before.contentHash);
    expect(edited.key).toBe(before.key);
  });
});

describe("verse units", () => {
  test("one per verse of the translation, in order", () => {
    const units = chapter([2, "|", 1]);
    const verses = chunkUnits(units).filter((chunk) => chunk.kind === "verse");
    expect(verses.map((chunk) => chunk.units)).toEqual(units.map((u) => [u]));
  });

  test("a combined verse covers each canonical verse it maps to", async () => {
    const [combined] = await buildPassages([unit(1, "section", ["TST.1.1", "TST.1.2"])]);
    expect(combined).toMatchObject({
      startVerseKey: "TST.1.1",
      endVerseKey: "TST.1.2",
      verseIds: ["id-TST.1.1", "id-TST.1.2"],
    });
  });

  test("a canonical verse split across two verses is listed once", async () => {
    const units = [unit(1, "section", ["TST.1.1"]), unit(2, null, ["TST.1.1"])];
    const context = (await buildPassages(units)).find((p) => p.kind === "context");
    expect(context?.verseIds).toEqual(["id-TST.1.1"]);
  });

  test("a verse with no canonical verse is refused", async () => {
    await expect(buildPassages([unit(1, "section", [])])).rejects.toThrow(
      "covers no canonical verse",
    );
  });
});

describe("context passages", () => {
  test("a section that fits is one passage; a single verse has none", () => {
    expect(contexts(chapter([2, 3, "|", 1, "|", 2]))).toEqual(["1-5", "7-8"]);
  });

  test("never cross a section", () => {
    expect(contexts(chapter([4, "|", 4]))).toEqual(["1-4", "5-8"]);
  });

  test("a long section is split at paragraph breaks", () => {
    // Paragraphs 1-2, 3-4, 5, 6-7, 8, 9-13.
    expect(contexts(chapter([2, 2, 1, 2, 1, 5]))).toEqual(["1-8", "9-13"]);
  });

  test("a long paragraph is split into overlapping windows that cover it", () => {
    const passages = contexts(chapter([20]));
    expect(passages).toEqual(["1-8", "7-14", "13-20"]);
  });

  test("a short passage borrows the verses before it", () => {
    // Paragraphs 1-6, 7-8, 9: the last is too short on its own.
    expect(contexts(chapter([6, 2, 1]))).toEqual(["1-8", "7-9"]);
  });

  test("a short passage at the start of a section borrows the verses after it", () => {
    expect(contexts(chapter([1, 10]))).toEqual(["1-3", "2-7", "6-11"]);
  });

  test.each([9, 10, 15, 17, 30, 61])(
    "a %i-verse paragraph gives windows within the limits",
    (length) => {
      const chunks = chunkUnits(chapter([length])).filter((c) => c.kind === "context");
      const covered = new Set(chunks.flatMap((c) => c.units.map((u) => u.sourceReference)));
      expect(covered.size).toBe(length);
      for (const { units: run } of chunks) {
        expect(run.length).toBeGreaterThanOrEqual(LIMITS.minVerses);
        expect(run.length).toBeLessThanOrEqual(LIMITS.maxVerses);
      }
    },
  );
});
