// Resolving references against stored verses. Real verses come only from the
// committed fixtures; rows marked synthetic are made up and are not scripture.
import { describe, expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import { parseReference } from "../../convex/lib/search/reference";
import { resolveReference } from "../../convex/lib/search/resolve";
import { fixture } from "./fixtures";
import type { Backend } from "./seed";
import { testBackend } from "./setup";

async function imported(...inputs: [string, string][]) {
  const t = testBackend();
  for (const code of new Set(inputs.map(([code]) => code))) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
  for (const [code, name] of inputs) {
    await t.mutation(internal.ingestion.chapter, fixture(code, name));
  }
  return t;
}

function resolve(t: Backend, query: string) {
  const parsed = parseReference(query);
  if (parsed?.kind !== "reference") throw new Error(`${query} did not parse`);
  return t.run((ctx) => resolveReference(ctx, parsed.reference));
}

describe("resolving", () => {
  test("a verse", async () => {
    const t = await imported(["BSB", "MRK-7"]);
    expect(await resolve(t, "Mk 7:6")).toMatchObject({
      ok: true,
      label: "Mark 7:6",
      verses: [{ key: "MRK.7.6" }],
    });
  });

  test("a range, in order", async () => {
    const t = await imported(["BSB", "ACT-10"]);
    const result = await resolve(t, "Acts 10:9-16");
    expect(result.ok && result.verses.map((v) => v.key)).toEqual(
      Array.from({ length: 8 }, (_, i) => `ACT.10.${i + 9}`),
    );
  });

  test("a whole chapter", async () => {
    const t = await imported(["BSB", "PSA-3"]);
    const result = await resolve(t, "Psalm 3");
    expect(result).toMatchObject({ ok: true, label: "Psalms 3" });
    expect(result.ok && result.verses).toHaveLength(8);
  });

  test("a verse only one translation has", async () => {
    const bsb = await imported(["BSB", "MRK-7"]);
    expect(await resolve(bsb, "Mark 7:16")).toEqual({
      ok: false,
      label: "Mark 7:16",
      message: "No translation here has Mark 7:16",
    });
    const both = await imported(["BSB", "MRK-7"], ["ENGWEBP", "MRK-7"]);
    expect(await resolve(both, "Mark 7:16")).toMatchObject({ ok: true, verses: [{ key: "MRK.7.16" }] });
    // A range across the gap keeps the verses that exist.
    const range = await resolve(bsb, "Mark 7:14-17");
    expect(range.ok && range.verses.map((v) => v.key)).toEqual(["MRK.7.14", "MRK.7.15", "MRK.7.17"]);
  });
});

describe("saying why a reference is not found", () => {
  test.each([
    ["Mark 7:99", "Mark 7 has 37 verses"],
    ["Mark 7:30-40", "Mark 7 has 37 verses"],
    ["Mark 9", "Mark has 7 chapters"],
    ["Mark 6", "Mark 6 is not available yet"],
    ["Genesis 1", "Genesis is not available yet"],
  ])("%s: %s", async (query, message) => {
    // Only Mark 7 is stored here, so Mark "has 7 chapters" in this test.
    const t = await imported(["BSB", "MRK-7"]);
    expect(await resolve(t, query)).toMatchObject({ ok: false, message });
  });

  test("a passage too long to show as one result", async () => {
    const t = testBackend();
    // Synthetic: two chapters of 150 verses each, with no text.
    await t.run(async (ctx) => {
      const bookId = await ctx.db.insert("books", {
        key: "PSA",
        slug: "psalms",
        title: "Psalms",
        testament: "old",
        order: 19,
        canon: "protestant-66",
      });
      for (const number of [1, 2]) {
        const chapterId = await ctx.db.insert("chapters", { bookId, number });
        for (let verse = 1; verse <= 150; verse++) {
          await ctx.db.insert("verses", {
            key: `PSA.${number}.${verse}`,
            bookId,
            chapterId,
            label: String(verse),
            order: 19_000_000 + number * 1_000 + verse,
          });
        }
      }
    });
    expect(await resolve(t, "Psalm 1")).toMatchObject({ ok: true });
    expect(await resolve(t, "Psalms 1-2")).toMatchObject({
      ok: false,
      message: "Ask for 200 verses or fewer at a time",
    });
  });
});
