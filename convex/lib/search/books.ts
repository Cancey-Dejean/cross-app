/**
 * The names a reader may type for each book: its title, its source code and
 * common abbreviations. Titles and codes come from `ingest/books.ts`; only the
 * extra names are listed here. Every name maps to exactly one book.
 */
import { books } from "../ingest/books";

/** Extra names per book code, in the normalized form `normalizeBookName` gives. */
const EXTRA: Record<string, string[]> = {
  GEN: ["gen", "ge", "gn"],
  EXO: ["exod", "exo", "ex"],
  LEV: ["lev", "le", "lv"],
  NUM: ["num", "nu", "nm", "nb"],
  DEU: ["deut", "dt", "de"],
  JOS: ["josh", "jsh"],
  JDG: ["judg", "jg", "jdgs"],
  RUT: ["ru", "rth"],
  "1SA": ["1 sam", "1 sa", "1 sm"],
  "2SA": ["2 sam", "2 sa", "2 sm"],
  "1KI": ["1 kgs", "1 ki", "1 kin"],
  "2KI": ["2 kgs", "2 ki", "2 kin"],
  "1CH": ["1 chr", "1 ch", "1 chron"],
  "2CH": ["2 chr", "2 ch", "2 chron"],
  EZR: ["ezr"],
  NEH: ["ne"],
  EST: ["esth", "es"],
  JOB: ["jb"],
  PSA: ["ps", "psalm", "pss", "psm"],
  PRO: ["prov", "prv", "pr"],
  ECC: ["eccl", "ec", "eccles", "qoh"],
  SNG: ["song", "songs", "song of solomon", "sos", "canticles", "cant"],
  ISA: ["is"],
  JER: ["je", "jr"],
  LAM: ["la"],
  EZK: ["ezek", "eze"],
  DAN: ["da", "dn"],
  HOS: ["ho"],
  JOL: ["jl"],
  AMO: ["am"],
  OBA: ["obad", "ob"],
  JON: ["jnh"],
  MIC: ["mc"],
  NAM: ["nah", "na"],
  HAB: ["hb"],
  ZEP: ["zeph", "zp"],
  HAG: ["hg"],
  ZEC: ["zech", "zc"],
  MAL: ["ml"],
  MAT: ["matt", "mt"],
  MRK: ["mk", "mr"],
  LUK: ["luk", "lk"],
  JHN: ["jn", "joh"],
  ACT: ["ac"],
  ROM: ["ro", "rm"],
  "1CO": ["1 cor", "1 co"],
  "2CO": ["2 cor", "2 co"],
  GAL: ["ga"],
  EPH: ["ephes"],
  PHP: ["phil", "pp"],
  COL: [],
  "1TH": ["1 thess", "1 thes", "1 th"],
  "2TH": ["2 thess", "2 thes", "2 th"],
  "1TI": ["1 tim", "1 ti"],
  "2TI": ["2 tim", "2 ti"],
  TIT: [],
  PHM: ["philem", "phlm", "pm"],
  HEB: [],
  JAS: ["jm"],
  "1PE": ["1 pet", "1 pe", "1 pt"],
  "2PE": ["2 pet", "2 pe", "2 pt"],
  "1JN": ["1 jn", "1 jhn", "1 jo"],
  "2JN": ["2 jn", "2 jhn", "2 jo"],
  "3JN": ["3 jn", "3 jhn", "3 jo"],
  JUD: ["jd"],
  REV: ["re", "revelations"],
};

/** Books with one chapter, where a single number names a verse (`Jude 3`). */
export const SINGLE_CHAPTER = new Set(["OBA", "PHM", "2JN", "3JN", "JUD"]);

const ORDINALS: Record<string, string> = {
  first: "1",
  "1st": "1",
  i: "1",
  second: "2",
  "2nd": "2",
  ii: "2",
  third: "3",
  "3rd": "3",
  iii: "3",
};

/**
 * Lower case, no full stops, hyphens as spaces, a leading ordinal as a digit
 * followed by one space: `I John`, `1john` and `1 Jn.` become `1 john`, `1 jn`.
 */
export function normalizeBookName(name: string) {
  const words = name
    .toLowerCase()
    .replace(/\./g, " ")
    .replace(/-/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length > 1 && ORDINALS[words[0]]) words[0] = ORDINALS[words[0]];
  return words.join(" ").replace(/^([123])\s*(?=[a-z])/, "$1 ");
}

function buildNames() {
  const names = new Map<string, string>();
  for (const book of books) {
    const extra = EXTRA[book.key];
    if (!extra) throw new Error(`No book names listed for ${book.key}`);
    for (const name of [book.title, book.key, ...extra]) {
      const normal = normalizeBookName(name);
      const taken = names.get(normal);
      if (taken && taken !== book.key) {
        throw new Error(`Book name "${normal}" is used by ${taken} and ${book.key}`);
      }
      names.set(normal, book.key);
    }
  }
  return names;
}

/** Normalized book name to book code. */
export const BOOK_NAMES: ReadonlyMap<string, string> = buildNames();

/** The book code for a name a reader typed, or `undefined`. */
export function bookFromName(name: string) {
  return BOOK_NAMES.get(normalizeBookName(name));
}
