/** The committed source fixtures: real, unchanged API responses. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { internal } from "../../convex/_generated/api";
import type { MappingException } from "../../convex/lib/ingest/versification";
import { testBackend } from "./setup";

const root = join(process.cwd(), "tests/fixtures/scripture");
export const RETRIEVED_AT = Date.UTC(2026, 10, 29);

export function fixture(code: string, name: string) {
  return {
    translationCode: code,
    payload: readFileSync(join(root, code, `${name}.json`), "utf8"),
    sourceUrl: `https://bible.helloao.org/api/${code}/${name.replace("-", "/")}.json`,
    retrievedAt: RETRIEVED_AT,
  };
}

export function allFixtures() {
  return ["BSB", "ENGWEBP"].flatMap((code) =>
    readdirSync(join(root, code))
      .filter((file) => file.endsWith(".json"))
      .sort()
      .map((file) => fixture(code, file.replace(".json", ""))),
  );
}

/** A test backend with both translations approved and every fixture imported. */
export async function loadedBackend() {
  const t = testBackend();
  for (const code of ["BSB", "ENGWEBP"]) {
    await t.mutation(internal.rights.approve, { code, reviewedBy: "tester" });
  }
  for (const input of allFixtures()) {
    await t.mutation(internal.ingestion.chapter, input);
  }
  return t;
}

/**
 * Synthetic mapping exceptions, for tests only: none is a reviewed mapping.
 * Each pair is a source reference and the canonical keys it maps to.
 */
export const synthetic = (
  translationCode: string,
  type: MappingException["type"],
  pairs: [string, string[]][],
): MappingException[] =>
  pairs.map(([sourceReference, canonicalKeys]) => ({
    translationCode,
    sourceReference,
    canonicalKeys,
    type,
    evidence: "synthetic, for tests",
  }));

const crossReferenceRoot = join(process.cwd(), "tests/fixtures/cross-references");

/** A committed cross-reference chapter: a real, unchanged API response. */
export function crossReferenceFixture(name: string, datasetId = "open-cross-ref") {
  return {
    datasetId,
    payload: readFileSync(join(crossReferenceRoot, datasetId, `${name}.json`), "utf8"),
    sourceUrl: `https://bible.helloao.org/api/d/${datasetId}/${name.replace("-", "/")}.json`,
    retrievedAt: RETRIEVED_AT,
  };
}

export const CROSS_REFERENCE_FIXTURES = ["DEU-14", "LEV-11", "MRK-7"];
