// References, book names and query checks. Pure functions: no database.
import { describe, expect, test } from "vitest";

import { books } from "../../convex/lib/ingest/books";
import { BOOK_NAMES, bookFromName, normalizeBookName } from "../../convex/lib/search/books";
import { checkQuery, normalizeQuery } from "../../convex/lib/search/query";
import { formatReference, parseReference, type Reference } from "../../convex/lib/search/reference";

function reference(query: string): Reference {
  const parsed = parseReference(query);
  if (parsed?.kind !== "reference") throw new Error(`${query} did not parse: ${JSON.stringify(parsed)}`);
  return parsed.reference;
}

describe("book names", () => {
  test("every book is found by its title, its code and its slug", () => {
    for (const book of books) {
      expect(bookFromName(book.title), book.title).toBe(book.key);
      expect(bookFromName(book.key), book.key).toBe(book.key);
      expect(bookFromName(book.slug), book.slug).toBe(book.key);
    }
  });

  test.each([
    ["I John", "1JN"],
    ["1john", "1JN"],
    ["1 Jn.", "1JN"],
    ["First Corinthians", "1CO"],
    ["2nd Kings", "2KI"],
    ["III John", "3JN"],
    ["Song of Solomon", "SNG"],
    ["song-of-songs", "SNG"],
    ["Psalm", "PSA"],
    ["Ps", "PSA"],
    ["Rev.", "REV"],
    ["Phil", "PHP"],
    ["Philem", "PHM"],
  ])("%s is %s", (name, key) => {
    expect(bookFromName(name)).toBe(key);
  });

  test.each(["Love", "Chapter", "Jo", "Ti", "Corinthians"])("%s is not a book", (name) => {
    expect(bookFromName(name)).toBeUndefined();
  });

  test("names are stored normalized", () => {
    for (const name of BOOK_NAMES.keys()) expect(normalizeBookName(name)).toBe(name);
  });
});

describe("parsing references", () => {
  test.each([
    ["John 3:16", { bookKey: "JHN", start: { chapter: 3, verse: 16 }, end: { chapter: 3, verse: 16 } }],
    ["jn 3.16", { bookKey: "JHN", start: { chapter: 3, verse: 16 }, end: { chapter: 3, verse: 16 } }],
    ["John 3:16-18", { bookKey: "JHN", start: { chapter: 3, verse: 16 }, end: { chapter: 3, verse: 18 } }],
    ["John 3:16 – 18", { bookKey: "JHN", start: { chapter: 3, verse: 16 }, end: { chapter: 3, verse: 18 } }],
    ["John 3:16–4:2", { bookKey: "JHN", start: { chapter: 3, verse: 16 }, end: { chapter: 4, verse: 2 } }],
    ["Rom 14", { bookKey: "ROM", start: { chapter: 14 }, end: { chapter: 14 } }],
    ["Romans 14-15", { bookKey: "ROM", start: { chapter: 14 }, end: { chapter: 15 } }],
    ["1 John 1:9", { bookKey: "1JN", start: { chapter: 1, verse: 9 }, end: { chapter: 1, verse: 9 } }],
    ["1john1:9", { bookKey: "1JN", start: { chapter: 1, verse: 9 }, end: { chapter: 1, verse: 9 } }],
    ["Jude 3", { bookKey: "JUD", start: { chapter: 1, verse: 3 }, end: { chapter: 1, verse: 3 } }],
    ["Jude 3-5", { bookKey: "JUD", start: { chapter: 1, verse: 3 }, end: { chapter: 1, verse: 5 } }],
    ["Jude 1:3", { bookKey: "JUD", start: { chapter: 1, verse: 3 }, end: { chapter: 1, verse: 3 } }],
    ["  Acts   10 : 9 - 16  ", { bookKey: "ACT", start: { chapter: 10, verse: 9 }, end: { chapter: 10, verse: 16 } }],
  ])("%s", (query, expected) => {
    expect(reference(query)).toEqual(expected);
  });

  test.each([
    "John",
    "what does John 3:16 mean",
    "John 3:16 love",
    "love 1:1",
    "3:16",
    "eating pork",
    "",
  ])("%j is not a reference", (query) => {
    expect(parseReference(query)).toBeNull();
  });

  test.each([
    ["John 0", "start at 1"],
    ["John 3:0", "start at 1"],
    ["John 3:18-16", "comes before its start"],
    ["John 4:2-3:16", "comes before its start"],
    ["Romans 14-15:3", "Give a verse"],
  ])("%s is invalid", (query, message) => {
    const parsed = parseReference(query);
    expect(parsed).toMatchObject({ kind: "invalid" });
    expect(parsed?.kind === "invalid" && parsed.message).toContain(message);
  });
});

describe("formatting references", () => {
  test.each([
    ["jn 3.16", "John 3:16"],
    ["John 3:16-18", "John 3:16–18"],
    ["John 3:16-4:2", "John 3:16–4:2"],
    ["rom 14", "Romans 14"],
    ["rom 14-15", "Romans 14–15"],
    ["jude 3", "Jude 1:3"],
    ["1 jn 1:9", "1 John 1:9"],
  ])("%s as %s", (query, label) => {
    expect(formatReference(reference(query))).toBe(label);
  });
});

describe("queries", () => {
  test("keep every word, negations included", () => {
    const text = "what does the Bible say about not worrying, and never doing without?";
    expect(checkQuery(text)).toEqual({ ok: true, text });
  });

  test("normalize quotes, apostrophes, control characters and spacing only", () => {
    expect(normalizeQuery("  don’t\tbe  “anxious”\u0000 ")).toBe(`don't be "anxious"`);
    expect(normalizeQuery("ｐｏｒｋ")).toBe("pork");
  });

  test.each([
    ["a", "too-short"],
    ["   a  ", "too-short"],
    ["x".repeat(201), "too-long"],
    // Refused before normalizing, though the spaces would collapse.
    [`pork${" ".repeat(2000)}`, "too-long"],
    ["?!", "no-words"],
  ])("refuse %j as %s", (query, reason) => {
    expect(checkQuery(query)).toMatchObject({ ok: false, reason });
  });

  test("accept the limits themselves", () => {
    expect(checkQuery("ok")).toMatchObject({ ok: true });
    expect(checkQuery("x".repeat(200))).toMatchObject({ ok: true });
    // Characters a reader sees, not UTF-16 units.
    expect(checkQuery("🙏".repeat(200))).toMatchObject({ ok: false, reason: "no-words" });
    expect(checkQuery(`a${"🙏".repeat(199)}`)).toMatchObject({ ok: true });
  });
});
