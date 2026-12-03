/**
 * Builds a chapter's passages: one per verse of the translation, and short
 * contextual passages of a few verses. The same chapter always gives the same
 * passages, keys and hashes.
 *
 * Contextual passages stay inside one section (the verses between two
 * headings) and follow the source's paragraph breaks. A section that fits is
 * one passage. A longer one is split at paragraph breaks; a paragraph that is
 * itself too long is split into evenly spaced, overlapping windows.
 */
import type { Id } from "../../_generated/dataModel";
import { sha256 } from "../ingest/hash";

/** Bump when the passages built from the same chapter change. */
export const CHUNKING_VERSION = "1";

export const LIMITS = {
  /** Fewest verses in a contextual passage, unless its section is shorter. */
  minVerses: 3,
  maxVerses: 8,
  /** About how many verses neighbouring windows of a long paragraph share. */
  overlap: 2,
};

/** A source-level break that comes before a verse. */
export type Break = "section" | "paragraph" | null;

/** One verse of the translation, as the chapter orders it. */
export type Unit = {
  /** The translation's own reference, such as `MRK.7.1`. */
  sourceReference: string;
  text: string;
  /** The canonical verses it covers, in order. More than one if combined. */
  verses: { id: Id<"verses">; key: string }[];
  breakBefore: Break;
};

export type PassageDraft = {
  key: string;
  kind: "verse" | "context";
  startVerseKey: string;
  endVerseKey: string;
  verseIds: Id<"verses">[];
  searchText: string;
  contentHash: string;
  chunkingVersion: string;
};

/** Splits units into runs, starting a new run where `starts` says so. */
function splitWhere<T>(items: readonly T[], starts: (item: T) => boolean) {
  const runs: T[][] = [];
  for (const item of items) {
    if (!runs.length || starts(item)) runs.push([]);
    runs[runs.length - 1].push(item);
  }
  return runs;
}

/** Evenly spaced windows of at most `maxVerses` that cover a long run. */
function windows(run: readonly Unit[]): Unit[][] {
  const { maxVerses, overlap } = LIMITS;
  const count = Math.ceil((run.length - overlap) / (maxVerses - overlap));
  const size = Math.ceil((run.length + (count - 1) * overlap) / count);
  return Array.from({ length: count }, (_, i) => {
    const start = Math.round((i * (run.length - size)) / (count - 1));
    return run.slice(start, start + size);
  });
}

/** Contextual passages for one section. */
function sectionChunks(section: readonly Unit[]): Unit[][] {
  const { minVerses, maxVerses } = LIMITS;
  if (section.length < 2) return [];
  if (section.length <= maxVerses) return [[...section]];

  const chunks: Unit[][] = [];
  let current: Unit[] = [];
  const flush = () => {
    if (current.length) chunks.push(current);
    current = [];
  };
  const paragraphs = splitWhere(section, (unit) => unit.breakBefore !== null);
  for (const paragraph of paragraphs) {
    if (paragraph.length > maxVerses) {
      flush();
      chunks.push(...windows(paragraph));
      continue;
    }
    if (current.length + paragraph.length > maxVerses) flush();
    current.push(...paragraph);
  }
  flush();

  // A chunk too short to give context borrows the verses before it (or, at
  // the start of the section, after it). Its end stays put, so keys differ.
  return chunks.map((chunk) => {
    if (chunk.length >= minVerses) return chunk;
    const end = section.indexOf(chunk[chunk.length - 1]) + 1;
    const start = Math.max(0, end - minVerses);
    return section.slice(start, Math.max(end, start + minVerses));
  });
}

/** The verse units and contextual passages of one chapter, in order. */
export function chunkUnits(units: readonly Unit[]) {
  const sections = splitWhere(units, (unit) => unit.breakBefore === "section");
  return [
    ...units.map((unit) => ({ kind: "verse" as const, units: [unit] })),
    ...sections.flatMap(sectionChunks).map((chunk) => ({
      kind: "context" as const,
      units: chunk,
    })),
  ];
}

/** Keys are the translation's own references, so a chapter's sort together. */
function keyOf(kind: "verse" | "context", units: readonly Unit[]) {
  const first = units[0].sourceReference;
  return kind === "verse"
    ? first
    : `${first}-${units[units.length - 1].sourceReference}`;
}

export async function buildPassages(
  units: readonly Unit[],
): Promise<PassageDraft[]> {
  // Two chunks with the same ends would be the same passage.
  const chunks = new Map(
    chunkUnits(units).map((chunk) => [keyOf(chunk.kind, chunk.units), chunk]),
  );
  return await Promise.all(
    [...chunks].map(async ([key, { kind, units: chunk }]) => {
      const verses = chunk.flatMap((unit) => unit.verses);
      if (!verses.length) {
        throw new Error(`${chunk[0].sourceReference} covers no canonical verse`);
      }
      // A canonical verse split across two of the translation's verses is
      // listed once.
      const verseIds = [...new Set(verses.map((verse) => verse.id))];
      const searchText = chunk.map((unit) => unit.text).join(" ");
      return {
        key,
        kind,
        startVerseKey: verses[0].key,
        endVerseKey: verses[verses.length - 1].key,
        verseIds,
        searchText,
        // The text alone: a vector stays valid while its text is unchanged.
        contentHash: await sha256(searchText),
        chunkingVersion: CHUNKING_VERSION,
      };
    }),
  );
}
