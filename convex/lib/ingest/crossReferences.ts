/**
 * Validates and parses one chapter of a cross-reference dataset. The source is
 * untrusted. A chapter in a shape this parser has not seen is rejected whole,
 * as scripture chapters are. A single reference it cannot read is kept, with
 * the reason, so the importer can quarantine it; it is never guessed.
 */
import { findBook } from "./books";
import {
  list,
  object,
  onlyKeys,
  PayloadError,
  positive,
  text,
  type Json,
} from "./parse";

/** Bump when the parsed output changes, so a re-import rewrites chapters. */
export const CROSS_REFERENCE_PARSER_VERSION = "1";

const RAW_CHARS = 1000;

/** A target in the dataset's own numbering: one verse, or a run in a chapter. */
export type Target = {
  bookKey: string;
  chapter: number;
  verse: number;
  endVerse?: number;
};

/**
 * Why a reference could not be read:
 * - `invalidReference`: an unknown field, a book outside the canon, or a
 *   number that is not a positive whole number.
 * - `crossChapterRange`: `endVerse` is not after `verse`. The API gives one
 *   chapter for a range, so a range into the next chapter (such as Romans
 *   4:24–5:1, given as `ROM 4:24`, `endVerse` 1) has no known end.
 *   Some ranges past their chapter look ordinary in this form and cannot be
 *   caught here: Leviticus 1:1–5:6 arrives as `LEV 1:1`, `endVerse` 6
 *   (docs/decisions/0010).
 */
export type ReferenceProblem = "invalidReference" | "crossChapterRange";

export type ParsedReference = {
  /** Position in the dataset's list for its verse, from 0. */
  rank: number;
  /** The reference exactly as the dataset gave it, as JSON. */
  raw: string;
  /** As supplied. Its meaning is not documented; it may be negative. */
  score?: number;
} & (
  | { target: Target }
  | { problem: ReferenceProblem; detail: string }
);

export type ParsedCrossReferenceChapter = {
  datasetId: string;
  licenseUrl: string;
  licenseNotes: string;
  /** The dataset's own SHA-256 of its whole content, used as its version. */
  datasetVersion: string;
  bookKey: string;
  chapter: number;
  /** Source verses in the dataset's numbering, each with its references. */
  verses: { verse: number; references: ParsedReference[] }[];
};

function fail(message: string): never {
  throw new PayloadError(message);
}

function count(value: unknown, path: string) {
  if (!Number.isInteger(value) || (value as number) < 0) {
    fail(`${path} is not a count`);
  }
  return value as number;
}

function reference(value: unknown, rank: number, path: string): ParsedReference {
  const raw = (JSON.stringify(value) ?? String(value)).slice(0, RAW_CHARS);
  try {
    const ref = object(value, path);
    onlyKeys(ref, ["book", "chapter", "verse", "endVerse", "score"], path);
    const bookKey = text(ref.book, `${path}.book`);
    if (!findBook(bookKey)) fail(`${path}.book "${bookKey}" is not in the supported canon`);
    const chapter = positive(ref.chapter, `${path}.chapter`);
    const verse = positive(ref.verse, `${path}.verse`);
    const endVerse =
      ref.endVerse === undefined ? undefined : positive(ref.endVerse, `${path}.endVerse`);
    if (
      ref.score !== undefined &&
      (typeof ref.score !== "number" || !Number.isFinite(ref.score))
    ) {
      fail(`${path}.score is not a number`);
    }
    const base = {
      rank,
      raw,
      ...(ref.score === undefined ? {} : { score: ref.score as number }),
    };
    if (endVerse !== undefined && endVerse <= verse) {
      return {
        ...base,
        problem: "crossChapterRange",
        detail: `${path} ends at verse ${endVerse}, not after verse ${verse}`,
      };
    }
    return {
      ...base,
      target: {
        bookKey,
        chapter,
        verse,
        ...(endVerse === undefined ? {} : { endVerse }),
      },
    };
  } catch (error) {
    if (!(error instanceof PayloadError)) throw error;
    return { rank, raw, problem: "invalidReference", detail: error.message };
  }
}

export function parseCrossReferenceChapter(
  payload: unknown,
): ParsedCrossReferenceChapter {
  const root = object(payload, "payload");
  const dataset = object(root.dataset, "dataset");
  const book = object(root.book, "book");
  const bookKey = text(book.id, "book.id");
  if (!findBook(bookKey)) fail(`book "${bookKey}" is not in the supported canon`);

  const chapter = object(root.chapter, "chapter");
  onlyKeys(chapter, ["number", "content"], "chapter");
  const number = positive(chapter.number, "chapter.number");

  let previous = 0;
  let total = 0;
  const verses = list(chapter.content, "chapter.content").map((item, i) => {
    const path = `chapter.content[${i}]`;
    const value: Json = object(item, path);
    onlyKeys(value, ["verse", "references"], path);
    const verse = positive(value.verse, `${path}.verse`);
    if (verse <= previous) fail(`${path}.verse ${verse} is out of order or repeated`);
    previous = verse;
    const references = list(value.references, `${path}.references`).map(
      (ref, rank) => reference(ref, rank, `${path}.references[${rank}]`),
    );
    total += references.length;
    return { verse, references };
  });

  // The payload states its own totals; a mismatch means something was lost.
  if (count(root.numberOfVerses, "numberOfVerses") !== verses.length) {
    fail(`numberOfVerses is ${String(root.numberOfVerses)}, but ${verses.length} were given`);
  }
  if (count(root.numberOfReferences, "numberOfReferences") !== total) {
    fail(`numberOfReferences is ${String(root.numberOfReferences)}, but ${total} were given`);
  }

  return {
    datasetId: text(dataset.id, "dataset.id"),
    licenseUrl: text(dataset.licenseUrl, "dataset.licenseUrl"),
    licenseNotes: text(dataset.licenseNotes, "dataset.licenseNotes"),
    datasetVersion: text(dataset.sha256, "dataset.sha256"),
    bookKey,
    chapter: number,
    verses,
  };
}
