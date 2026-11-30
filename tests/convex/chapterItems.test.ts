// Runs the real fixtures through import, the reader query and the layout code.
import { beforeAll, describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { chapterItems, linesOf, type ChapterData } from "../../src/components/reader/chapter-items";
import { allFixtures } from "./fixtures";
import { testBackend } from "./setup";

const t = testBackend();

beforeAll(async () => {
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
  for (const input of allFixtures()) {
    await t.mutation(internal.ingestion.chapter, input);
  }
});

const read = async (translation: string, book: string, chapter: number) =>
  (await t.query(api.reader.chapter, { translation, book, chapter }))!;

const verses = (data: ChapterData) =>
  chapterItems(data).filter((item) => item.type === "verse");
const missing = (data: ChapterData) =>
  chapterItems(data).filter((item) => item.type === "missing");

const CHAPTERS = [
  ["leviticus", 11],
  ["deuteronomy", 14],
  ["psalms", 3],
  ["mark", 7],
  ["acts", 10],
  ["romans", 14],
] as const;

test.each(CHAPTERS)(
  "drawing %s %i keeps every verse's words, in order",
  async (book, chapter) => {
    for (const code of ["BSB", "ENGWEBP"]) {
      const data = await read(code === "BSB" ? "bsb" : "web", book, chapter);
      const source = allFixtures().find(
        (f) => f.translationCode === code && f.sourceUrl.endsWith(`/${book === "psalms" ? "PSA" : book === "mark" ? "MRK" : book === "acts" ? "ACT" : book === "romans" ? "ROM" : book === "leviticus" ? "LEV" : "DEU"}/${chapter}.json`),
      )!;
      const expected = JSON.parse(source.payload)
        .chapter.content.filter((b: { type: string }) => b.type === "verse")
        .map((b: { content: (string | { text?: string })[] }) =>
          b.content.map((p) => (typeof p === "string" ? p : (p.text ?? ""))).join("").replace(/\s/g, ""),
        );
      const drawn = verses(data).map((v) =>
        v.lines.map((line) => line.text).join("").replace(/\s/g, ""),
      );
      expect(drawn).toEqual(expected);
    }
  },
);

describe("missing numbers", () => {
  test("sit between their neighbors", async () => {
    const items = chapterItems(await read("bsb", "mark", 7));
    const at = items.findIndex((item) => item.type === "missing");
    expect(items[at]).toMatchObject({ numbers: [16], elsewhere: ["web"] });
    const numbers = items.flatMap((i) => (i.type === "verse" ? [i.number] : i.type === "missing" ? i.numbers : []));
    expect(numbers).toEqual([...Array(37).keys()].map((i) => i + 1));
  });

  test("a trailing run shares one note", async () => {
    expect(missing(await read("bsb", "romans", 14))).toMatchObject([
      { numbers: [24, 25, 26] },
    ]);
    expect(missing(await read("web", "romans", 14))).toEqual([]);
  });
});

describe("lines", () => {
  test("keep a title apart from the verse's words", async () => {
    const [first] = verses(await read("bsb", "psalms", 3));
    expect(first.lines[0].kind).toBe("title");
    expect(first.lines.slice(1).every((line) => line.kind === "text")).toBe(true);
  });

  test("keep punctuation after a footnote on the same poetry line", () => {
    expect(
      linesOf([
        { type: "text", text: "made-up line", poem: 1 },
        { type: "footnote", noteId: 1 },
        { type: "text", text: "." },
      ]),
    ).toMatchObject([{ text: "made-up line.", poem: 1 }]);
  });
});
