// The parallel comparison lines translations up by canonical verse (ADR 0003).
// Real text comes only from the committed fixtures; the mapping exceptions are
// made up to test the rules, and none of them is a reviewed mapping.
import { beforeAll, describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { importChapter } from "../../convex/lib/importChapter";
import { compareHref } from "../../convex/lib/links";
import {
  chosenOf,
  ownReference,
  rangeLabel,
  rangeOf,
  stateHref,
  type CompareData,
} from "../../src/components/compare/compare-state";
import { fixture, loadedBackend, synthetic } from "./fixtures";

type Backend = Awaited<ReturnType<typeof loadedBackend>>;

const compare = async (t: Backend, book: string, chapter: number) =>
  (await t.query(api.compare.chapter, { book, chapter }))!;

const row = (data: CompareData, number: number) => data.rows.find((r) => r.number === number)!;
const kinds = (data: CompareData, number: number) => row(data, number).cells.map((c) => c.kind);

/** The stored text of a translation's own verse. */
const storedText = (t: Backend, code: string, sourceReference: string) =>
  t.run(async (ctx) => {
    const translation = await ctx.db
      .query("translations")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique();
    const row = await ctx.db
      .query("verseTexts")
      .withIndex("by_translation_and_sourceReference", (q) =>
        q.eq("translationId", translation!._id).eq("sourceReference", sourceReference),
      )
      .unique();
    return row!.text;
  });

describe("with the default mapping", () => {
  let t: Backend;
  beforeAll(async () => {
    t = await loadedBackend();
  });

  test("one column per translation that has the chapter, with its credit", async () => {
    const data = await compare(t, "mark", 7);
    expect(data.book).toEqual({ slug: "mark", title: "Mark" });
    expect(data.translations.map((x) => x.slug)).toEqual(["bsb", "web"]);
    for (const translation of data.translations) {
      expect(translation.attribution).toMatch(/Public domain/);
      expect(translation.retrievedAt).toBe(Date.UTC(2026, 10, 29));
    }
  });

  test("a verse both translations have shows each stored text", async () => {
    const data = await compare(t, "mark", 7);
    const [bsb, web] = row(data, 15).cells;
    expect(bsb).toMatchObject({ kind: "text", text: await storedText(t, "BSB", "MRK.7.15") });
    expect(web).toMatchObject({ kind: "text", text: await storedText(t, "ENGWEBP", "MRK.7.15") });
    expect(ownReference(data, 15, bsb)).toBeNull();
  });

  test("a verse one translation lacks is a note in its cell", async () => {
    const mark = await compare(t, "mark", 7);
    expect(kinds(mark, 16)).toEqual(["missing", "text"]);
    const romans = await compare(t, "romans", 14);
    for (const n of [24, 25, 26]) expect(kinds(romans, n)).toEqual(["missing", "text"]);
    expect(romans.rows.at(-1)!.number).toBe(26);
  });

  test("every row of every fixture chapter has a cell for each column", async () => {
    for (const [book, chapter] of [
      ["leviticus", 11],
      ["deuteronomy", 14],
      ["psalms", 3],
      ["mark", 7],
      ["acts", 10],
      ["romans", 14],
    ] as const) {
      const data = await compare(t, book, chapter);
      const numbers = data.rows.map((r) => r.number);
      expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      for (const r of data.rows) {
        expect(r.cells).toHaveLength(2);
        expect(r.cells.some((c) => c.kind === "text")).toBe(true);
      }
    }
  });

  test("an unknown book or chapter, or one no translation has, is null", async () => {
    expect(await t.query(api.compare.chapter, { book: "nowhere", chapter: 1 })).toBeNull();
    expect(await t.query(api.compare.chapter, { book: "mark", chapter: 99 })).toBeNull();
    expect(await t.query(api.compare.chapter, { book: "mark", chapter: 8 })).toBeNull();
  });

  test("a disabled translation is not a column", async () => {
    const t2 = await loadedBackend();
    await t2.mutation(internal.rights.disable, { code: "BSB", reviewedBy: "tester", notes: "test" });
    const data = await compare(t2, "mark", 7);
    expect(data.translations.map((x) => x.slug)).toEqual(["web"]);
    expect(data.rows.every((r) => r.cells.length === 1)).toBe(true);
  });
});

describe("with other numbering", () => {
  test("a verse numbered differently lines up by canonical verse", async () => {
    const t = await loadedBackend();
    // Synthetic: the BSB's 7:15 is canonical Mark 7:16.
    await t.run((ctx) =>
      importChapter(ctx, fixture("BSB", "MRK-7"), synthetic("BSB", "alternate", [["MRK.7.15", ["MRK.7.16"]]])),
    );
    const data = await compare(t, "mark", 7);
    const [bsb] = row(data, 16).cells;
    expect(bsb).toMatchObject({ kind: "text", text: await storedText(t, "BSB", "MRK.7.15") });
    expect(ownReference(data, 16, bsb)).toBe("Mark 7:15");
    expect(kinds(data, 15)).toEqual(["missing", "text"]);
  });

  test("a text that covers two verses is shown once", async () => {
    const t = await loadedBackend();
    // Synthetic: the BSB's 7:15 covers canonical 7:15 and 7:16.
    await t.run((ctx) =>
      importChapter(
        ctx,
        fixture("BSB", "MRK-7"),
        synthetic("BSB", "combined", [["MRK.7.15", ["MRK.7.15", "MRK.7.16"]]]),
      ),
    );
    const data = await compare(t, "mark", 7);
    expect(row(data, 15).cells[0].kind).toBe("text");
    expect(row(data, 16).cells[0]).toEqual({ kind: "covered", in: 15 });
  });

  test("text another translation prints in another chapter is not a row here", async () => {
    const t = await loadedBackend();
    // Synthetic, after the WEB's Romans 14:24–26: other translations print
    // these words as Romans 16:25–27.
    await t.run((ctx) =>
      importChapter(
        ctx,
        fixture("ENGWEBP", "ROM-14"),
        synthetic("ENGWEBP", "alternate", [
          ["ROM.14.24", ["ROM.16.25"]],
          ["ROM.14.25", ["ROM.16.26"]],
          ["ROM.14.26", ["ROM.16.27"]],
        ]),
      ),
    );
    const data = await compare(t, "romans", 14);
    expect(data.rows.at(-1)!.number).toBe(23);
  });
});

describe("the address", () => {
  const numbers = Array.from({ length: 37 }, (_, i) => i + 1);

  test("reads a range, a verse or nothing", () => {
    expect(rangeOf(undefined, numbers)).toEqual({ from: 1, to: 37, whole: true, invalid: false });
    expect(rangeOf("14-18", numbers)).toEqual({ from: 14, to: 18, whole: false, invalid: false });
    expect(rangeOf("16", numbers)).toEqual({ from: 16, to: 16, whole: false, invalid: false });
    expect(rangeOf("1-37", numbers)).toEqual({ from: 1, to: 37, whole: true, invalid: false });
  });

  test("shows the whole chapter for a range it doesn't have", () => {
    for (const bad of ["", "abc", "18-14", "0", "38", "30-40", "1-2-3", "1234"]) {
      expect(rangeOf(bad, numbers)).toEqual({ from: 1, to: 37, whole: true, invalid: true });
    }
    // A number with no row, such as one no translation has, is refused.
    expect(rangeOf("5", [1, 2, 3, 4, 6])).toMatchObject({ invalid: true });
  });

  test("keeps the chosen translations in column order", () => {
    expect(chosenOf(undefined, ["bsb", "web"])).toEqual(["bsb", "web"]);
    expect(chosenOf("web,bsb", ["bsb", "web"])).toEqual(["bsb", "web"]);
    expect(chosenOf("web", ["bsb", "web"])).toEqual(["web"]);
    expect(chosenOf("kjv", ["bsb", "web"])).toEqual(["bsb", "web"]);
  });

  test("writes only what differs from the whole chapter in every translation", () => {
    const page = { book: "mark", chapter: 7, numbers, available: ["bsb", "web"] };
    expect(stateHref(page, { from: 1, to: 37 }, ["bsb", "web"])).toBe("/compare/mark/7");
    expect(stateHref(page, { from: 14, to: 18 }, ["bsb", "web"])).toBe("/compare/mark/7?verses=14-18");
    expect(stateHref(page, { from: 16, to: 16 }, ["web"])).toBe("/compare/mark/7?verses=16&translations=web");
    expect(stateHref(page, { from: 1, to: 37 }, ["bsb"])).toBe("/compare/mark/7?translations=bsb");
  });

  test("a range past the chapter's end compares the chapter from that verse", () => {
    expect(compareHref("romans", 14, { from: 22, to: null })).toBe("/compare/romans/14#verse-22");
    expect(compareHref("acts", 10, { from: 9, to: 16 })).toBe("/compare/acts/10?verses=9-16");
    expect(compareHref("mark", 7, { from: 16 })).toBe("/compare/mark/7?verses=16");
  });

  test("names the range in the heading", async () => {
    const t = await loadedBackend();
    const data = await compare(t, "mark", 7);
    expect(rangeLabel(data, rangeOf(undefined, numbers))).toBe("Mark 7");
    expect(rangeLabel(data, rangeOf("16", numbers))).toBe("Mark 7:16");
    expect(rangeLabel(data, rangeOf("14-18", numbers))).toBe("Mark 7:14–18");
  });
});
