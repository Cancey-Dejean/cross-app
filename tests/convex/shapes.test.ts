// Source shapes found by the local full-corpus rehearsal. Every payload here is
// made up (see synthetic.ts).
import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import { parseChapter } from "../../convex/lib/ingest/parse";
import { linesOf } from "../../src/components/reader/chapter-items";
import { allFixtures } from "./fixtures";
import { testBackend } from "./setup";
import { note, syntheticChapter, syntheticInput, verseBlock } from "./synthetic";

const parse = (...args: Parameters<typeof syntheticChapter>) =>
  parseChapter(syntheticChapter(...args));
const subtitle = (...content: (string | Record<string, unknown>)[]) => ({
  type: "hebrew_subtitle",
  content,
});

describe("a heading inside a verse", () => {
  const content = [
    verseBlock(1, "Made-up first line.", { heading: "Made-up speaker" }, "Made-up second line."),
  ];

  test("keeps its place and stays out of the verse text", () => {
    const [verse] = parse(content).verses;
    expect(verse.text).toBe("Made-up first line. Made-up second line.");
    expect(verse.segments.map((s) => s.type)).toEqual(["text", "heading", "text"]);
    expect(verse.segments[1]).toEqual({ type: "heading", text: "Made-up speaker" });
  });

  test.each([
    ["an extra field", { heading: "Made-up", level: 2 }, "unknown field"],
    ["no words", { heading: " " }, "is not text"],
    ["a list", { heading: ["Made-up"] }, "is not text"],
  ])("is rejected with %s", (_name, part, message) => {
    expect(() => parse([verseBlock(1, "Made-up.", part)])).toThrow(message);
  });

  test("is drawn as its own line, apart from the words on either side", () => {
    expect(linesOf(parse(content).verses[0].segments)).toMatchObject([
      { kind: "text", text: "Made-up first line." },
      { kind: "heading", text: "Made-up speaker" },
      { kind: "text", text: "Made-up second line." },
    ]);
  });
});

describe("a footnote on a title", () => {
  const content = [subtitle("Made-up title.", { noteId: 7 }), verseBlock(1, "Made-up.")];

  test("is kept with the title, whose words are unchanged", () => {
    const chapter = parse(content, [note(7, 0)]);
    expect(chapter.blocks[0]).toEqual({ type: "subtitle", text: "Made-up title.", noteIds: [7] });
    expect(chapter.footnotes).toMatchObject([{ noteId: 7, verse: 0 }]);
  });

  test("may be numbered 0 only when a title refers to it", () => {
    expect(() => parse([verseBlock(1, "Made-up.", { noteId: 7 })], [note(7, 0)])).toThrow(
      "positive whole number",
    );
    expect(() => parse(content, [note(7, 0), note(8, 0)])).toThrow("positive whole number");
  });

  test("must exist", () => {
    expect(() => parse(content)).toThrow("missing footnote 7");
  });

  test("is rejected in a heading block, where none has been seen", () => {
    const heading = { type: "heading", content: ["Made-up.", { noteId: 7 }] };
    expect(() => parse([heading, verseBlock(1, "Made-up.")], [note(7, 1)])).toThrow("is not text");
  });

  test.each([
    ["has another field", [{ noteId: 7, text: "Made-up." }, "Made-up."], "unknown field"],
    ["is all the title has", [{ noteId: 7 }], "has no words"],
  ])("rejects a title part that %s", (_name, parts, message) => {
    expect(() => parse([subtitle(...parts), verseBlock(1, "Made-up.")], [note(7, 0)])).toThrow(message);
  });
});

describe("a verse that is only a footnote", () => {
  const content = [
    verseBlock(1, "Made-up one."),
    verseBlock(2, { noteId: 4 }),
    verseBlock(3, "Made-up three."),
  ];

  test("gets no text or layout, and is recorded with its footnote", () => {
    const chapter = parse(content, [note(4, 2)]);
    expect(chapter.verses.map((v) => v.number)).toEqual([1, 3]);
    expect(chapter.blocks).toHaveLength(2);
    expect(chapter.wordlessVerses).toEqual([{ sourceReference: "PSA.1.2", noteIds: [4] }]);
    expect(chapter.footnotes).toMatchObject([{ noteId: 4, verse: 2 }]);
    expect(chapter.verses.map((v) => v.text).join(" ")).not.toContain("Made-up note");
  });

  test.each<[string, (string | Record<string, unknown>)[]]>([
    ["nothing", []],
    ["a footnote and a line break", [{ noteId: 4 }, { lineBreak: true }]],
    ["a footnote and a heading", [{ noteId: 4 }, { heading: "Made-up" }]],
    ["a footnote and a title", [{ noteId: 4 }, { text: "Made-up", descriptive: true }]],
  ])("is not any verse without words: %s is rejected", (_name, parts) => {
    expect(() => parse([verseBlock(1, "Made-up."), verseBlock(2, ...parts)], [note(4, 2)])).toThrow(
      "has no verse text",
    );
  });

  test("still needs its footnote, its place in order and the source's count", () => {
    expect(() => parse(content)).toThrow("missing footnote 4");
    expect(() => parse([verseBlock(2, { noteId: 4 }), verseBlock(2, "Made-up.")], [note(4, 2)])).toThrow(
      "out of order",
    );
    const short = syntheticChapter(content, [note(4, 2)]);
    short.numberOfVerses = 2;
    expect(() => parseChapter(short)).toThrow("numberOfVerses");
  });

  test("cannot make up a whole chapter", () => {
    expect(() => parse([verseBlock(1, { noteId: 4 })], [note(4, 1)])).toThrow("no verses");
  });
});

describe("importing the new shapes", () => {
  const payload = syntheticChapter(
    [
      subtitle("Made-up title.", { noteId: 7 }),
      verseBlock(1, "Made-up one.", { heading: "Made-up speaker" }, "Made-up more."),
      verseBlock(2, { noteId: 4 }),
    ],
    [note(7, 0), note(4, 2)],
  );

  test("stores them apart from verse text, and a rerun changes nothing", async () => {
    const t = testBackend();
    await t.mutation(internal.rights.approve, { code: "BSB", reviewedBy: "tester" });
    const run = () => t.mutation(internal.ingestion.chapter, syntheticInput(payload));
    const stored = () =>
      t.run(async (ctx) => ({
        texts: await ctx.db.query("verseTexts").collect(),
        mappings: await ctx.db.query("verseMappings").collect(),
        verses: await ctx.db.query("verses").collect(),
        contents: await ctx.db.query("chapterContents").collect(),
      }));

    expect(await run()).toEqual({ status: "imported", verses: 1 });
    const first = await stored();
    expect(first.texts.map((v) => v.text)).toEqual(["Made-up one. Made-up more."]);
    expect([first.mappings.length, first.verses.map((v) => v.key)]).toEqual([1, ["PSA.1.1"]]);
    expect(first.contents[0].blocks[0]).toMatchObject({ noteIds: [7] });
    expect(first.contents[0].wordlessVerses).toEqual([{ sourceReference: "PSA.1.2", noteIds: [4] }]);

    expect(await run()).toEqual({ status: "unchanged", verses: 1 });
    expect(await stored()).toEqual(first);
  });
});

test("chapters without these shapes gain no new fields", () => {
  for (const { payload } of allFixtures()) {
    const chapter = parseChapter(JSON.parse(payload));
    expect(chapter).not.toHaveProperty("wordlessVerses");
    for (const block of chapter.blocks) expect(block).not.toHaveProperty("noteIds");
  }
});
