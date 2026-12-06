// Related passages from the committed cross-reference fixtures (Leviticus 11,
// Deuteronomy 14 and Mark 7), over the six scripture fixtures in both
// translations. No embedding model is active, so text search is keyword only.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { canonicalOrder, findBook } from "../../convex/lib/ingest/books";
import { EXPANSION, parseVerseKey } from "../../convex/lib/related";
import type { SearchHit } from "../../convex/lib/search/hits";
import {
  CROSS_REFERENCE_FIXTURES,
  crossReferenceFixture,
  loadedBackend,
  RETRIEVED_AT,
} from "./fixtures";
import type { Backend } from "./seed";

const VISITOR = "00000000-0000-4000-8000-000000000002";

/** Search answers only with the gateway secret `/api/search` sends (ADR 0015). */
const GATEWAY = "test-gateway-secret-0123456789abcdef";

beforeEach(() => {
  vi.stubEnv("SEARCH_GATEWAY_SECRET", GATEWAY);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const APPROVED_CREDIT =
  "Cross-references: Bible Cross References by OpenBible.info, CC BY 4.0. Changes were made to the data to fit the Free Use Bible API format.";

async function backend() {
  const t = await loadedBackend();
  for (const name of CROSS_REFERENCE_FIXTURES) {
    await t.mutation(internal.crossReferences.chapter, crossReferenceFixture(name));
  }
  return t;
}

const forPassage = (t: Backend, start: string, end = start) =>
  t.query(api.related.forPassage, { span: { start, end } });

async function search(t: Backend, query: string, filters = {}) {
  const result = await t.action(api.search.search, {
    query,
    filters,
    visitor: VISITOR,
    gateway: GATEWAY,
  });
  if (result.kind !== "results") throw new Error(`No results for ${query}`);
  return result;
}

function interval({ start, end }: SearchHit["span"]): [number, number] {
  const at = (key: string) => {
    const parts = parseVerseKey(key)!;
    return canonicalOrder(findBook(parts.bookKey)!.order, parts.chapter, parts.verse);
  };
  return [at(start), at(end)];
}

const overlap = (a: SearchHit, b: SearchHit) => {
  const [x, y] = [interval(a.span), interval(b.span)];
  return x[0] <= y[1] && y[0] <= x[1];
};

describe("a passage's cross-references", () => {
  test("come in the dataset's order, without the passage itself or overlapping targets", async () => {
    const t = await backend();
    // Mark 7:23 lists Mark 7:15 first, inside the passage; Mark 7:15 lists
    // Acts 10:14–16 after Mark 7:19 lists Acts 10:15, so the range is dropped.
    const answer = await forPassage(t, "MRK.7.15", "MRK.7.23");
    if (answer.status !== "ok") throw new Error(answer.status);
    expect(answer.items.map((item) => item.label)).toEqual([
      "Leviticus 11:42–47",
      "Romans 14:1–12",
      "Romans 14:17",
      "Acts 10:15",
      "Acts 10:28",
    ]);
    expect(answer.total).toBe(5);
  });

  test("are hydrated with exact text and where to read them, and never a score", async () => {
    const t = await backend();
    const answer = await forPassage(t, "MRK.7.19");
    if (answer.status !== "ok") throw new Error(answer.status);
    const [first] = answer.items;
    expect(first).toMatchObject({
      key: "xref:ROM.14.1-ROM.14.12",
      label: "Romans 14:1–12",
      matchType: "crossReference",
      translation: { shortName: "BSB" },
      chapter: { book: "romans", number: 14 },
      marked: { from: 1, to: 12 },
      span: { start: "ROM.14.1", end: "ROM.14.12" },
      href: "/bible/bsb/romans/14#verse-1",
    });
    const texts = await t.run((ctx) => ctx.db.query("verseTexts").collect());
    const bsb = await t.run(async (ctx) =>
      (await ctx.db.query("translations").collect()).find((row) => row.code === "BSB")!,
    );
    const romans = texts
      .filter((row) => row.translationId === bsb._id && /^ROM\.14\.(\d+)$/.test(row.sourceReference))
      .filter((row) => Number(row.sourceReference.split(".")[2]) <= 12)
      .sort((a, b) => Number(a.sourceReference.split(".")[2]) - Number(b.sourceReference.split(".")[2]));
    expect(first.text).toBe(romans.map((row) => row.text).join(" "));
    expect(JSON.stringify(answer)).not.toMatch(/score/i);
  });

  test("carry the approved credit and the chapter's retrieval date", async () => {
    const t = await backend();
    const answer = await forPassage(t, "MRK.7.19");
    expect(answer.status === "ok" && answer.credit).toEqual({
      text: APPROVED_CREDIT,
      name: "Bible Cross References",
      website: "https://www.openbible.info/labs/cross-references/",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      retrievedFrom: RETRIEVED_AT,
      retrievedTo: RETRIEVED_AT,
    });
  });

  test("are empty, with no credit, for a verse whose references are all elsewhere", async () => {
    const t = await backend();
    // Mark 7:21's references all point outside the six fixture chapters.
    expect(await forPassage(t, "MRK.7.21")).toEqual({
      status: "ok",
      items: [],
      total: 0,
      credit: null,
    });
  });

  test("are not listed for a passage longer than 10 verses", async () => {
    const t = await backend();
    expect(await forPassage(t, "MRK.7.1", "MRK.7.11")).toEqual({ status: "too-long", limit: 10 });
    expect((await forPassage(t, "MRK.7.1", "MRK.7.10")).status).toBe("ok");
  });

  test.each([
    ["not a key", "MRK.7.1"],
    ["MRK.7.2", "MRK.7.1"],
    ["MRK.7.1", "ACT.10.1"],
    ["MRK.99.1", "MRK.99.1"],
    ["XYZ.1.1", "XYZ.1.1"],
  ])("refuse %s to %s", async (start, end) => {
    const t = await backend();
    expect(await forPassage(t, start, end)).toEqual({ status: "not-found" });
  });
});

describe("search's one-hop expansion", () => {
  test("adds a result's cross-references apart from it, naming the result", async () => {
    const t = await backend();
    const result = await search(t, "pig");
    expect(result.results.map((hit) => hit.label).sort()).toEqual([
      "Deuteronomy 14:8",
      "Leviticus 11:7",
    ]);
    // Leviticus 11:7 lists Deuteronomy 14:8, already a result.
    expect(result.linked).toMatchObject([
      {
        label: "Leviticus 11:26–27",
        matchType: "crossReference",
        linkedFrom: "Deuteronomy 14:8",
      },
    ]);
    expect(result.linkedCredit).toMatchObject({ text: APPROVED_CREDIT, retrievedFrom: RETRIEVED_AT });
  });

  test("is bounded and never repeats a result's verses or its own", async () => {
    const t = await backend();
    const result = await search(t, "defile");
    expect(result.results.length).toBeGreaterThan(EXPANSION.seeds);
    const { linked } = result;
    // Mark 7:2 also lists Acts 10:14–15, but each result adds at most two.
    expect(linked.map((hit) => `${hit.label} from ${hit.linkedFrom}`)).toEqual([
      "Leviticus 11:41–42 from Leviticus 11:43",
      "Deuteronomy 14:2 from Leviticus 11:44",
      "Acts 10:28 from Mark 7:2",
      "Romans 14:14 from Mark 7:2",
    ]);
    expect(linked.length).toBeLessThanOrEqual(EXPANSION.total);
    const seeds = result.results.slice(0, EXPANSION.seeds).map((hit) => hit.label);
    for (const label of new Set(linked.map((hit) => hit.linkedFrom))) {
      expect(seeds).toContain(label);
      const fromSeed = linked.filter((hit) => hit.linkedFrom === label);
      expect(fromSeed.length).toBeLessThanOrEqual(EXPANSION.perSeed);
    }
    for (const [i, hit] of linked.entries()) {
      expect(result.results.some((other) => overlap(hit, other))).toBe(false);
      expect(linked.slice(i + 1).some((other) => overlap(hit, other))).toBe(false);
    }
  });

  test("keeps to the search's filters", async () => {
    const t = await backend();
    const inDeuteronomy = await search(t, "pig", { bookKey: "DEU" });
    expect(inDeuteronomy.results.map((hit) => hit.label)).toEqual(["Deuteronomy 14:8"]);
    expect(inDeuteronomy.linked).toEqual([]);
    expect(inDeuteronomy.linkedCredit).toBeNull();

    const inOldTestament = await search(t, "pig", { testament: "old" });
    expect(inOldTestament.linked.map((hit) => hit.label)).toEqual(["Leviticus 11:26–27"]);
    const inNewTestament = await search(t, "unclean", { testament: "new" });
    for (const hit of inNewTestament.linked) {
      expect(findBook(hit.bookKey)!.testament).toBe("new");
    }
  });

  test("does not run for an exact reference", async () => {
    const t = await backend();
    const result = await search(t, "Mark 7:19");
    expect(result).toMatchObject({ mode: "reference", linked: [], linkedCredit: null });
  });

  test("finds nothing before cross-references are imported", async () => {
    const t = await loadedBackend();
    const result = await search(t, "pig");
    expect(result.results).toHaveLength(2);
    expect(result).toMatchObject({ linked: [], linkedCredit: null });
  });
});
