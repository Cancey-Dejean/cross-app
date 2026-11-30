// A stored chapter is rewritten when its content hash changes. These are the
// hashes of the fixtures as first imported. If one changes, every stored copy of
// such a chapter will be written again: make sure that is intended, and see
// PARSER_VERSION in parse.ts.
import { expect, test } from "vitest";

import { internal } from "../../convex/_generated/api";
import { allFixtures } from "./fixtures";
import { testBackend } from "./setup";

const EXPECTED: Record<string, string> = {
  "BSB ACT.10": "d9e179a89151aba1070f8106c0facabbd274543308d6ceca9fc092b6cebc16e4",
  "BSB DEU.14": "01b4fa26f09db918bc2d6e30ef348187aee8c9075ff10993a8963e7ee9164cf5",
  "BSB LEV.11": "5446a237ed49475ee248acb84580f776363fe1566cb8e23e57db70f11eb2a8fe",
  "BSB MRK.7": "a33acc134411ffb944adf6f7ea0c9faf4a23e7e5294378d9b44dcb785f6281f9",
  "BSB PSA.3": "5c08705e1df0e2b924ab0c88859ecf17f02b28b976096e540baac3b0185a78eb",
  "BSB ROM.14": "5372105981a1cf15ecb13579b185279e3381e53c3040f701dad01dae879f7768",
  "ENGWEBP ACT.10": "dd9460635099da4d9d104569edf9ce4d273a836c387ef81d0c300e70555211f8",
  "ENGWEBP DEU.14": "2ffde3fc8890de5c5f24c7857266f025849a3cc7ff66bdfb9056a5dcb5a4cb17",
  "ENGWEBP LEV.11": "6b6d3245f5da4daf112f58b06b71ea24cf39a413f9f73b2f55d8636e5f837ee0",
  "ENGWEBP MRK.7": "e7103741184bb810b209d52e0dc9456973f7fb31eadd6809ad3367e5dd8efc4b",
  "ENGWEBP PSA.3": "58a4741997add47820c06e0c56a097750bf0380f189e9fbed6cdcee4684ebc34",
  "ENGWEBP ROM.14": "8bbd88542a4cfd7dd660b9b441ab81a1148265d2e4102a5ece8809853c27cff5",
};

test("fixture chapters keep their content hashes", async () => {
  const t = testBackend();
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
  for (const input of allFixtures()) {
    await t.mutation(internal.ingestion.chapter, input);
  }
  const stored = await t.run(async (ctx) => {
    const codes = new Map(
      (await ctx.db.query("translations").collect()).map((row) => [row._id, row.code]),
    );
    return Object.fromEntries(
      (await ctx.db.query("chapterContents").collect()).map((row) => [
        `${codes.get(row.translationId)} ${row.bookKey}.${row.number}`,
        row.contentHash,
      ]),
    );
  });
  expect(stored).toEqual(EXPECTED);
});
