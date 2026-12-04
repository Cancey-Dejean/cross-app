// The translation switch follows canonical verses (ADR 0003). Real text comes
// only from the committed fixtures; the mapping exceptions below are made up to
// test the rules, and none of them is a reviewed mapping.
import { beforeAll, describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { importChapter } from "../../convex/lib/importChapter";
import type { MappingException } from "../../convex/lib/ingest/versification";
import {
  anchorsOf,
  chapterItems,
  numberingNotes,
  placeIn,
  switchHref,
  type ChapterData,
} from "../../src/components/reader/chapter-items";
import { allFixtures, fixture } from "./fixtures";
import { testBackend } from "./setup";

type Backend = ReturnType<typeof testBackend>;

async function loaded() {
  const t = testBackend();
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
  for (const input of allFixtures()) {
    await t.mutation(internal.ingestion.chapter, input);
  }
  return t;
}

const reader = (t: Backend) => async (translation: string, book: string, chapter: number) =>
  (await t.query(api.reader.chapter, { translation, book, chapter }))!;

/** The page fields the switch reads. */
const page = (data: ChapterData) => ({
  book: data.book.slug,
  chapter: data.chapter,
  counterparts: data.counterparts,
});

/** A synthetic exception: these verses are numbered differently. */
const alternate = (
  translationCode: string,
  pairs: [string, string][],
): MappingException[] =>
  pairs.map(([sourceReference, canonicalKey]) => ({
    translationCode,
    sourceReference,
    canonicalKeys: [canonicalKey],
    type: "alternate",
    evidence: "synthetic, for tests",
  }));

describe("with the default mapping", () => {
  let read: ReturnType<typeof reader>;
  let t: Backend;
  beforeAll(async () => {
    t = await loaded();
    read = reader(t);
  });

  test("a verse both translations have keeps its number", async () => {
    const bsb = await read("bsb", "mark", 7);
    expect(placeIn(bsb.counterparts, 31, "web")).toEqual({
      translation: "web",
      shortName: "WEB",
      book: "mark",
      bookTitle: "Mark",
      chapter: 7,
      verse: 31,
      missing: false,
    });
    expect(switchHref(page(bsb), "web", 31)).toBe("/bible/web/mark/7#verse-31");
    expect(numberingNotes(bsb, 31)).toEqual([]);
  });

  test("a verse the other translation lacks lands on its note there", async () => {
    const web = await read("web", "mark", 7);
    expect(placeIn(web.counterparts, 16, "bsb")).toMatchObject({
      chapter: 7,
      verse: 16,
      missing: true,
    });
    expect(switchHref(page(web), "bsb", 16)).toBe("/bible/bsb/mark/7#verse-16");
    expect(numberingNotes(web, 16)).toEqual(["not in the BSB"]);

    // And back: the BSB's note for 16 leads to the WEB's verse 16.
    const bsb = await read("bsb", "mark", 7);
    expect(switchHref(page(bsb), "web", 16)).toBe("/bible/web/mark/7#verse-16");
    expect(numberingNotes(bsb, 16)).toEqual([]);
  });

  test("every number in a missing run is explained", async () => {
    const web = await read("web", "romans", 14);
    for (const n of [24, 25, 26]) {
      expect(switchHref(page(web), "bsb", n)).toBe(`/bible/bsb/romans/14#verse-${n}`);
      expect(numberingNotes(web, n)).toEqual(["not in the BSB"]);
    }
  });

  test("every anchor on a page has a counterpart", async () => {
    for (const translation of ["bsb", "web"]) {
      for (const [book, chapter] of [
        ["leviticus", 11],
        ["deuteronomy", 14],
        ["psalms", 3],
        ["mark", 7],
        ["acts", 10],
        ["romans", 14],
      ] as const) {
        const data = await read(translation, book, chapter);
        const anchors = [...anchorsOf(chapterItems(data))].sort((a, b) => a - b);
        expect(data.counterparts.map((c) => c.anchor)).toEqual(anchors);
        expect(data.counterparts.every((c) => c.places.length === 1)).toBe(true);
      }
    }
  });

  test("no target, or a number the page lacks, keeps the address as it is", async () => {
    const bsb = await read("bsb", "mark", 7);
    expect(switchHref(page(bsb), "web", null)).toBe("/bible/web/mark/7");
    expect(switchHref(page(bsb), "web", 99)).toBe("/bible/web/mark/7#verse-99");
    // The translation on screen is never a counterpart of itself.
    expect(switchHref(page(bsb), "bsb", 31)).toBe("/bible/bsb/mark/7#verse-31");
  });

  test("a disabled translation is not a destination", async () => {
    await t.mutation(internal.rights.disable, {
      code: "ENGWEBP",
      reviewedBy: "tester",
      notes: "test",
    });
    const bsb = await read("bsb", "mark", 7);
    expect(bsb.counterparts.every((c) => c.places.length === 0)).toBe(true);
    expect(numberingNotes(bsb, 16)).toEqual([]);
  });
});

describe("with alternate numbering", () => {
  test("follows the canonical verse, not the number", async () => {
    const t = await loaded();
    // Synthetic: the BSB's 7:15 is canonical Mark 7:16.
    await t.run((ctx) =>
      importChapter(ctx, fixture("BSB", "MRK-7"), alternate("BSB", [["MRK.7.15", "MRK.7.16"]])),
    );
    const read = reader(t);
    const web = await read("web", "mark", 7);
    expect(switchHref(page(web), "bsb", 16)).toBe("/bible/bsb/mark/7#verse-15");
    expect(numberingNotes(web, 16)).toEqual(["Mark 7:15 in the BSB"]);

    // Canonical 7:15 has no BSB text, and the BSB's own 7:15 is another verse,
    // so no BSB address names the gap: the switch opens the chapter.
    expect(placeIn(web.counterparts, 15, "bsb")).toMatchObject({ verse: null, missing: true });
    expect(switchHref(page(web), "bsb", 15)).toBe("/bible/bsb/mark/7");
    expect(numberingNotes(web, 15)).toEqual(["not in the BSB"]);

    const bsb = await read("bsb", "mark", 7);
    expect(switchHref(page(bsb), "web", 15)).toBe("/bible/web/mark/7#verse-16");
    expect(numberingNotes(bsb, 15)).toEqual(["Mark 7:16 in the WEB"]);
  });

  test("keeps the reference across chapters", async () => {
    const t = await loaded();
    // Synthetic, after the WEB's Romans 14:24–26: other translations print
    // these words as Romans 16:25–27.
    await t.run((ctx) =>
      importChapter(
        ctx,
        fixture("ENGWEBP", "ROM-14"),
        alternate("ENGWEBP", [
          ["ROM.14.24", "ROM.16.25"],
          ["ROM.14.25", "ROM.16.26"],
          ["ROM.14.26", "ROM.16.27"],
        ]),
      ),
    );
    const web = await reader(t)("web", "romans", 14);
    expect(placeIn(web.counterparts, 25, "bsb")).toMatchObject({
      book: "romans",
      chapter: 16,
      verse: 26,
      missing: true,
    });
    expect(switchHref(page(web), "bsb", 25)).toBe("/bible/bsb/romans/16#verse-26");
    expect(numberingNotes(web, 25)).toEqual(["not in the BSB"]);
  });
});
