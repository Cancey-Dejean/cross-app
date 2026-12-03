/**
 * Recognizes a query that is only a Bible reference, such as `John 3:16`,
 * `Jn 3:16-18`, `Rom 14`, `Ps 23:1–6` or `John 3:16–4:2`. A query with any
 * other words is not a reference and goes to text search instead.
 *
 * This only reads the query. Whether the chapter and verses exist is checked
 * against stored verses by `resolve.ts`.
 */
import { findBook } from "../ingest/books";
import { bookFromName, SINGLE_CHAPTER } from "./books";

/** A verse position. `verse` is absent for a whole chapter. */
export type Point = { chapter: number; verse?: number };

export type Reference = {
  bookKey: string;
  start: Point;
  /** Equals `start` for a single verse or chapter. */
  end: Point;
};

export type Parsed =
  /** The query is not a reference. */
  | null
  | { kind: "reference"; reference: Reference }
  /** A known book with numbers that cannot be right, such as `John 0`. */
  | { kind: "invalid"; message: string };

// Book, chapter, optional verse, then an optional range end: an end chapter
// with ":" and the end number. Separators are normalized first: any dash is
// "-", and "." or ":" between numbers is ":".
const SHAPE = /^(.*?[a-z].*?)\s*(\d+)(?::(\d+))?(?:-(?:(\d+):)?(\d+))?$/;

function shape(query: string) {
  return query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/(\d)\s*[:.]\s*(\d)/g, "$1:$2")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReference(query: string): Parsed {
  const match = SHAPE.exec(shape(query));
  if (!match) return null;
  const [, name, c1] = match;
  // Groups that did not take part in the match are undefined.
  const [v1, c2, n2] = match.slice(3) as (string | undefined)[];
  const bookKey = bookFromName(name);
  if (!bookKey) return null;

  const title = findBook(bookKey)!.title;
  const invalid = (message: string): Parsed => ({ kind: "invalid", message });
  const n = (value: string | undefined) => (value === undefined ? undefined : Number(value));

  let start: Point;
  let end: Point;
  if (SINGLE_CHAPTER.has(bookKey) && v1 === undefined && c2 === undefined) {
    // `Jude 3` and `Jude 3-5` name verses of the only chapter.
    start = { chapter: 1, verse: Number(c1) };
    end = { chapter: 1, verse: n(n2) ?? Number(c1) };
  } else if (v1 === undefined) {
    // `Rom 14` or `Rom 14-15`: whole chapters. `Rom 14-15:3` is not accepted.
    if (c2 !== undefined) {
      return invalid(`Give a verse for the start of the range in ${title}`);
    }
    start = { chapter: Number(c1) };
    end = { chapter: n(n2) ?? Number(c1) };
  } else {
    start = { chapter: Number(c1), verse: Number(v1) };
    end =
      n2 === undefined
        ? start
        : { chapter: n(c2) ?? Number(c1), verse: Number(n2) };
  }

  const numbers = [start.chapter, start.verse, end.chapter, end.verse];
  if (numbers.some((value) => value === 0)) {
    return invalid(`Chapters and verses in ${title} start at 1`);
  }
  const before =
    end.chapter < start.chapter ||
    (end.chapter === start.chapter && (end.verse ?? 0) < (start.verse ?? 0));
  if (before) return invalid("The end of the range comes before its start");
  return { kind: "reference", reference: { bookKey, start, end } };
}

function point(p: Point) {
  return p.verse === undefined ? `${p.chapter}` : `${p.chapter}:${p.verse}`;
}

/** How a reference is shown: `John 3:16`, `John 3:16–18`, `Romans 14–15`. */
export function formatReference({ bookKey, start, end }: Reference) {
  const title = findBook(bookKey)!.title;
  const first = point(start);
  if (end.chapter === start.chapter && end.verse === start.verse) {
    return `${title} ${first}`;
  }
  const last =
    end.chapter === start.chapter && end.verse !== undefined
      ? `${end.verse}`
      : point(end);
  return `${title} ${first}–${last}`;
}
