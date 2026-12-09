// Addresses the proxy answers with a real 404 before a page streams (src/proxy.ts).
import { describe, expect, test } from "vitest";

import { approvedTranslations } from "../convex/lib/ingest/allowlist";
import { books, chapterCount } from "../convex/lib/ingest/books";
import { isKnownAddress } from "../src/lib/known-address";

describe("the canon's chapter counts", () => {
  test("cover all 66 books and 1,189 chapters", () => {
    const counts = books.map((book) => chapterCount(book.order));
    expect(counts.every((n) => Number.isInteger(n) && n! > 0)).toBe(true);
    expect(counts.reduce((sum, n) => sum! + n!, 0)).toBe(1189);
    expect(chapterCount(books.length + 1)).toBeUndefined();
  });

  test.each([
    ["genesis", 50],
    ["psalms", 150],
    ["joel", 3],
    ["malachi", 4],
    ["obadiah", 1],
    ["revelation", 22],
  ])("%s has %i", (slug, count) => {
    expect(chapterCount(books.find((b) => b.slug === slug)!.order)).toBe(count);
  });
});

describe("isKnownAddress", () => {
  test.each([
    "/bible/bsb/genesis/1",
    "/bible/web/genesis/50",
    "/bible/bsb/psalms/150",
    "/bible/web/song-of-songs/8",
    "/bible/bsb/1-john/5",
    "/compare/mark/7",
    "/compare/revelation/22",
    "/explore/MRK.7.19",
    "/explore/PSA.119.176",
    "/explore/1JN.5.21",
  ])("accepts %s", (path) => {
    expect(isKnownAddress(path)).toBe(true);
  });

  test("accepts every approved translation", () => {
    for (const { slug } of approvedTranslations) {
      expect(isKnownAddress(`/bible/${slug}/mark/7`)).toBe(true);
    }
  });

  test.each([
    ["a translation not on the allowlist", "/bible/kjv/mark/7"],
    ["a translation in capitals", "/bible/BSB/mark/7"],
    ["an unknown book", "/bible/bsb/nothing/1"],
    ["a book's code instead of its slug", "/bible/bsb/MRK/7"],
    ["a chapter past the book's end", "/bible/bsb/mark/99"],
    ["the chapter after the last", "/bible/bsb/genesis/51"],
    ["chapter zero", "/bible/bsb/mark/0"],
    ["a leading zero", "/bible/bsb/mark/07"],
    ["a chapter that is not a number", "/bible/bsb/mark/seven"],
    ["an unknown book to compare", "/compare/nothing/1"],
    ["a compared chapter past the end", "/compare/mark/17"],
    ["a compare chapter with a leading zero", "/compare/mark/07"],
    ["an unknown book code", "/explore/XYZ.1.1"],
    ["a book code in lower case", "/explore/mrk.7.19"],
    ["a verse key without a verse", "/explore/MRK.7"],
    ["a verse key with an extra part", "/explore/MRK.7.19.1"],
    ["an explored chapter past the end", "/explore/MRK.17.1"],
    ["verse zero", "/explore/MRK.7.0"],
    ["a verse past the longest chapter", "/explore/PSA.119.177"],
    ["a word", "/explore/model"],
  ])("refuses %s", (_, path) => {
    expect(isKnownAddress(path)).toBe(false);
  });

  test("reads encoded segments as the page would", () => {
    expect(isKnownAddress("/bible/bsb/%6Dark/7")).toBe(true);
    expect(isKnownAddress("/bible/bsb/mark%2F7/1")).toBe(false);
  });

  test.each([
    ["another page", "/search"],
    ["fewer segments than the reader", "/bible/bsb/mark"],
    ["more segments than the reader", "/bible/bsb/mark/7/extra"],
    ["a trailing slash", "/bible/bsb/mark/99/"],
    ["the bare section", "/compare"],
    ["a malformed escape", "/bible/bsb/%E0%A4%A/1"],
  ])("leaves %s to Next.js", (_, path) => {
    expect(isKnownAddress(path)).toBe(true);
  });

  test("a chapter that may not be stored yet still passes", () => {
    // Mark 8 exists in the canon; whether it is stored is the page's question.
    expect(isKnownAddress("/compare/mark/8")).toBe(true);
  });
});
