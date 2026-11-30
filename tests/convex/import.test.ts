// Real text comes only from the committed fixtures. Records marked "synthetic"
// are made up to test mapping rules and are not scripture.
import { describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import type { TableNames } from "../../convex/_generated/dataModel";
import { importChapter } from "../../convex/lib/importChapter";
import type { MappingException } from "../../convex/lib/ingest/versification";
import { allFixtures, fixture } from "./fixtures";
import { testBackend } from "./setup";

type Backend = ReturnType<typeof testBackend>;

async function approve(t: Backend) {
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
}

async function importAll(t: Backend) {
  const results = [];
  for (const input of allFixtures()) {
    results.push(await t.mutation(internal.ingestion.chapter, input));
  }
  return results;
}

const TABLES: TableNames[] = [
  "books",
  "chapters",
  "verses",
  "translations",
  "verseTexts",
  "verseMappings",
  "chapterContents",
  "translationBooks",
];

const snapshot = (t: Backend) =>
  t.run(async (ctx) => {
    const rows: Record<string, unknown[]> = {};
    for (const table of TABLES) rows[table] = await ctx.db.query(table).collect();
    return rows;
  });

describe("the allowlist", () => {
  test.each(["eng_kjv", "OTHER"])("refuses to approve %s", async (code) => {
    const t = testBackend();
    await expect(
      t.mutation(internal.rights.approve, { code, reviewedBy: "tester" }),
    ).rejects.toThrow("not approved");
  });

  test("refuses to import an unapproved source before parsing it", async () => {
    const t = testBackend();
    await expect(
      t.mutation(internal.ingestion.chapter, {
        ...fixture("BSB", "MRK-7"),
        translationCode: "eng_kjv",
        payload: "not even JSON",
      }),
    ).rejects.toThrow("not approved");
  });

  test("refuses to import before the decision is recorded", async () => {
    const t = testBackend();
    await expect(
      t.mutation(internal.ingestion.chapter, fixture("BSB", "MRK-7")),
    ).rejects.toThrow("no recorded approval");
  });

  test("refuses a payload from another translation or license", async () => {
    const t = testBackend();
    await approve(t);
    await expect(
      t.mutation(internal.ingestion.chapter, {
        ...fixture("ENGWEBP", "MRK-7"),
        translationCode: "BSB",
      }),
    ).rejects.toThrow('expected "BSB"');
    const changed = fixture("BSB", "MRK-7");
    await expect(
      t.mutation(internal.ingestion.chapter, {
        ...changed,
        payload: changed.payload.replaceAll(
          '"licenseUrl":"https://berean.bible/"',
          '"licenseUrl":"https://example.test/new-terms"',
        ),
      }),
    ).rejects.toThrow("license address");
  });

  test("approving twice keeps the first record", async () => {
    const t = testBackend();
    await approve(t);
    const first = await snapshot(t);
    await approve(t);
    expect(await snapshot(t)).toEqual(first);
  });
});

describe("importing the fixtures", () => {
  test("stores them, and a second run changes nothing", async () => {
    const t = testBackend();
    await approve(t);
    expect((await importAll(t)).every((r) => r.status === "imported")).toBe(true);
    const first = await snapshot(t);
    expect((await importAll(t)).every((r) => r.status === "unchanged")).toBe(true);
    expect(await snapshot(t)).toEqual(first);

    const expected = allFixtures().reduce(
      (sum, f) => sum + JSON.parse(f.payload).numberOfVerses,
      0,
    );
    expect(first.verseTexts).toHaveLength(expected);
    expect(first.verseMappings).toHaveLength(expected);
    expect(first.chapterContents).toHaveLength(allFixtures().length);
    expect(first.books).toHaveLength(6);
  });

  test("does not rewrite provenance when only the retrieval date differs", async () => {
    const t = testBackend();
    await approve(t);
    await t.mutation(internal.ingestion.chapter, fixture("BSB", "PSA-3"));
    const first = await snapshot(t);
    await t.mutation(internal.ingestion.chapter, {
      ...fixture("BSB", "PSA-3"),
      retrievedAt: Date.now(),
    });
    expect(await snapshot(t)).toEqual(first);
  });

  test("removes a verse the source no longer has", async () => {
    const t = testBackend();
    await approve(t);
    const input = fixture("BSB", "ROM-14");
    await t.mutation(internal.ingestion.chapter, input);
    const payload = JSON.parse(input.payload);
    // Synthetic change: drop the last verse.
    const last = payload.chapter.content.findLastIndex(
      (b: { type: string }) => b.type === "verse",
    );
    payload.chapter.content.splice(last, 1);
    payload.numberOfVerses -= 1;
    const result = await t.mutation(internal.ingestion.chapter, {
      ...input,
      payload: JSON.stringify(payload),
    });
    expect(result.status).toBe("updated");
    const rows = await snapshot(t);
    expect(rows.verseTexts).toHaveLength(payload.numberOfVerses);
    expect(rows.verseMappings).toHaveLength(payload.numberOfVerses);
  });

  test("writes nothing when a chapter is invalid", async () => {
    const t = testBackend();
    await approve(t);
    const before = await snapshot(t);
    const input = fixture("BSB", "ROM-14");
    const payload = JSON.parse(input.payload);
    payload.chapter.content.push({ type: "table" });
    await expect(
      t.mutation(internal.ingestion.chapter, {
        ...input,
        payload: JSON.stringify(payload),
      }),
    ).rejects.toThrow("unknown type");
    expect(await snapshot(t)).toEqual(before);
  });
});

describe("reviewed mapping exceptions (synthetic)", () => {
  const exception = (canonicalKeys: string[], type: MappingException["type"]) => [
    {
      translationCode: "BSB",
      sourceReference: "ROM.14.23",
      canonicalKeys,
      type,
      evidence: "synthetic test record, not a real mapping",
    },
  ];
  const mappingsOf = (t: Backend, sourceReference: string) =>
    t.run(async (ctx) => {
      const text = (await ctx.db.query("verseTexts").collect()).find(
        (row) => row.sourceReference === sourceReference,
      )!;
      const rows = await ctx.db
        .query("verseMappings")
        .withIndex("by_verseText_and_order", (q) => q.eq("verseTextId", text._id))
        .collect();
      return Promise.all(
        rows.map(async (row) => ({
          key: (await ctx.db.get(row.verseId))!.key,
          type: row.type,
        })),
      );
    });

  test("a combined verse maps to each canonical verse, in order", async () => {
    const t = testBackend();
    await approve(t);
    await t.run((ctx) =>
      importChapter(ctx, fixture("BSB", "ROM-14"), exception(["ROM.14.23", "ROM.14.99"], "combined")),
    );
    expect(await mappingsOf(t, "ROM.14.23")).toEqual([
      { key: "ROM.14.23", type: "combined" },
      { key: "ROM.14.99", type: "combined" },
    ]);
  });

  test("changing an exception replaces the old mapping, even across chapters", async () => {
    const t = testBackend();
    await approve(t);
    await t.run((ctx) => importChapter(ctx, fixture("BSB", "ROM-14"), []));
    await t.run((ctx) =>
      importChapter(ctx, fixture("BSB", "ROM-14"), exception(["ROM.99.1"], "alternate")),
    );
    expect(await mappingsOf(t, "ROM.14.23")).toEqual([
      { key: "ROM.99.1", type: "alternate" },
    ]);
  });

  test("an exception naming an unknown book fails the whole chapter", async () => {
    const t = testBackend();
    await approve(t);
    await expect(
      t.run((ctx) =>
        importChapter(ctx, fixture("BSB", "ROM-14"), exception(["TOB.1.1"], "alternate")),
      ),
    ).rejects.toThrow("unknown book");
    expect((await snapshot(t)).verseTexts).toHaveLength(0);
  });
});

describe("the unmatched verse report", () => {
  test("lists exactly the numbers one translation lacks, across pages", async () => {
    const t = testBackend();
    await approve(t);
    await importAll(t);
    const found = [];
    let cursor: string | null = null;
    let done = false;
    while (!done) {
      const page: { unmatched: { key: string; missingFrom: string[] }[]; isDone: boolean; continueCursor: string } =
        await t.query(internal.reports.unmatchedVerses, {
          paginationOpts: { numItems: 50, cursor },
        });
      found.push(...page.unmatched);
      cursor = page.continueCursor;
      done = page.isDone;
    }
    expect(found).toEqual(
      ["MRK.7.16", "ROM.14.24", "ROM.14.25", "ROM.14.26"].map((key) => ({
        key,
        missingFrom: ["BSB"],
      })),
    );
  });
});

describe("reader queries", () => {
  const read = (t: Backend, translation: string, book: string, chapter: number) =>
    t.query(api.reader.chapter, { translation, book, chapter });

  test("report a missing number and where it can be read", async () => {
    const t = testBackend();
    await approve(t);
    await importAll(t);
    const mark = (await read(t, "bsb", "mark", 7))!;
    expect(mark.numbers).toHaveLength(37);
    expect(mark.numbers[15]).toEqual({
      number: 16,
      sourceReference: null,
      elsewhere: ["web"],
    });
    const romans = (await read(t, "bsb", "romans", 14))!;
    expect(romans.numbers.filter((n) => !n.sourceReference).map((n) => n.number)).toEqual([24, 25, 26]);
    expect(await t.query(api.reader.navigation, { translation: "web" })).toHaveLength(6);
  });

  test("hide a disabled translation, including as a fallback", async () => {
    const t = testBackend();
    await approve(t);
    await importAll(t);
    await t.mutation(internal.rights.disable, {
      code: "ENGWEBP",
      reviewedBy: "tester",
      notes: "test",
    });
    expect(await read(t, "web", "mark", 7)).toBeNull();
    const mark = (await read(t, "bsb", "mark", 7))!;
    expect(mark.numbers[15].elsewhere).toEqual([]);
    expect(mark.translations.map((x) => x.slug)).toEqual(["bsb"]);
  });

  test("return null for unknown addresses", async () => {
    const t = testBackend();
    await approve(t);
    await importAll(t);
    expect(await read(t, "kjv", "mark", 7)).toBeNull();
    expect(await read(t, "bsb", "mark", 99)).toBeNull();
    expect(await read(t, "bsb", "nothing", 1)).toBeNull();
  });
});
