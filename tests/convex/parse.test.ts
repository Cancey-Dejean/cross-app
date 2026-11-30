import { describe, expect, test } from "vitest";

import { joinParts, parseChapter } from "../../convex/lib/ingest/parse";
import { allFixtures, fixture } from "./fixtures";

const parse = (code: string, name: string) =>
  parseChapter(JSON.parse(fixture(code, name).payload));
const verse = (chapter: ReturnType<typeof parse>, number: number) =>
  chapter.verses.find((v) => v.number === number);

describe("fixtures", () => {
  test.each(allFixtures())("$sourceUrl parses", ({ payload }) => {
    const source = JSON.parse(payload);
    const parsed = parseChapter(source);
    expect(parsed.verses).toHaveLength(source.numberOfVerses);
    expect(parsed.footnotes).toHaveLength(source.chapter.footnotes.length);
  });

  // The strongest check that parsing neither changes nor drops a word.
  test.each(allFixtures())(
    "$sourceUrl keeps every source character in order",
    ({ payload }) => {
      const source = JSON.parse(payload);
      const squash = (value: string) => value.replace(/\s/g, "");
      const parsed = parseChapter(source);
      for (const block of source.chapter.content) {
        if (block.type !== "verse") continue;
        const words = block.content
          .map((part: string | { text?: string; descriptive?: boolean }) =>
            typeof part === "string" ? part : part.descriptive ? "" : (part.text ?? ""),
          )
          .join("");
        expect(squash(verse(parsed, block.number)!.text)).toBe(squash(words));
      }
    },
  );

  test.each(allFixtures())(
    "$sourceUrl keeps headings and footnotes out of verse text",
    ({ payload }) => {
      const parsed = parseChapter(JSON.parse(payload));
      const all = parsed.verses.map((v) => v.text).join("\n");
      for (const block of parsed.blocks) {
        if (block.type === "heading" || block.type === "subtitle") {
          expect(all).not.toContain(block.text);
        }
      }
      for (const note of parsed.footnotes) expect(all).not.toContain(note.text);
    },
  );
});

describe("numbering and layout in the real fixtures", () => {
  test("BSB Mark 7 has no verse 16 and still ends at 37", () => {
    const mark = parse("BSB", "MRK-7");
    expect(verse(mark, 16)).toBeUndefined();
    expect(mark.verses.at(-1)!.number).toBe(37);
    expect(verse(parse("ENGWEBP", "MRK-7"), 16)).toBeDefined();
  });

  test("WEB Romans 14 runs to 26; BSB ends at 23", () => {
    expect(parse("ENGWEBP", "ROM-14").verses.at(-1)!.number).toBe(26);
    expect(parse("BSB", "ROM-14").verses.at(-1)!.number).toBe(23);
  });

  test("WEB's psalm title is a subtitle block", () => {
    const psalm = parse("ENGWEBP", "PSA-3");
    expect(psalm.blocks[0]).toMatchObject({ type: "subtitle" });
  });

  test("BSB's psalm title inside verse 1 is kept but left out of its text", () => {
    const first = verse(parse("BSB", "PSA-3"), 1)!;
    const title = first.segments.find((s) => s.type === "text" && s.descriptive);
    expect(title).toBeDefined();
    expect(first.text).not.toContain((title as { text: string }).text);
  });

  test("joining parts adds no space before closing punctuation", () => {
    // Mark 7:8 has a part that begins with a closing quote.
    expect(verse(parse("BSB", "MRK-7"), 8)!.text).not.toContain(" ”");
    expect(joinParts(["“Go", "”", ").", "(", "next"])).toBe("“Go”). (next");
  });

  test("spacing printed by the source is left alone", () => {
    // The BSB source itself has this space before the bracket.
    expect(verse(parse("BSB", "MRK-7"), 11)!.text).toContain("to God ),");
  });
});

describe("invalid payloads", () => {
  type Payload = {
    numberOfVerses: number;
    book: { id: string };
    chapter: {
      content: { type: string; number?: number; content?: unknown[] }[];
    };
  };
  // Each case damages a real payload in one way.
  const damaged = (change: (payload: Payload) => void) => {
    const payload: Payload = JSON.parse(fixture("BSB", "MRK-7").payload);
    change(payload);
    return () => parseChapter(payload);
  };
  const firstVerse = (p: Payload) =>
    p.chapter.content.find((b) => b.type === "verse")!;

  test.each<[string, (payload: Payload) => unknown, string]>([
    ["an unknown block", (p) => p.chapter.content.push({ type: "table" }), "unknown type"],
    ["an unknown verse part", (p) => firstVerse(p).content!.push({ heading: "x" }), "unknown field"],
    ["a repeated verse number", (p) => (firstVerse(p).number = 99), "out of order"],
    ["a footnote that does not exist", (p) => firstVerse(p).content!.push({ noteId: 999999 }), "missing footnote"],
    ["a wrong verse count", (p) => (p.numberOfVerses = 37), "numberOfVerses"],
    ["a book outside the canon", (p) => (p.book.id = "TOB"), "supported canon"],
  ])("reject %s", (_name, change, message) => {
    expect(damaged(change)).toThrow(message);
  });

  test("reject something that is not a chapter", () => {
    expect(() => parseChapter("<html></html>")).toThrow("Invalid source payload");
  });
});
