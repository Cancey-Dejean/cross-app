import acts from "../_data/xref/ACT-10.json";
import deut from "../_data/xref/DEU-14.json";
import lev from "../_data/xref/LEV-11.json";
import mark from "../_data/xref/MRK-7.json";
import romans from "../_data/xref/ROM-14.json";
import { chapterIn } from "./translations";

export const source = {
  id: "open-cross-ref",
  name: "OpenBible.info cross-references",
  url: "https://www.openbible.info/labs/cross-references/",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  changes: "Changes were made to the data to fit the Free Use Bible API format.",
};

/** USFM book codes in canon order. */
const codes =
  "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const names =
  "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalm,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",");

type Target = { book: string; chapter: number; verse: number; endVerse?: number; score?: number };
type File = {
  book: { id: string };
  chapter: { number: number; content: { verse: number; references: Target[] }[] };
};

const bySource = new Map<string, Target[]>();
for (const file of [lev, deut, mark, acts, romans] as unknown as File[]) {
  for (const entry of file.chapter.content) {
    bySource.set(`${file.book.id}.${file.chapter.number}.${entry.verse}`, entry.references);
  }
}

export const sourceKeys = [...bySource.keys()];

/** "MRK.7.19" or "MAT.15.16-17" */
export type VerseKey = string;

export type Reference = {
  key: VerseKey;
  label: string;
  /** As supplied by the dataset. Its scale is not defined here. */
  score: number | null;
};

function parse(key: VerseKey) {
  const [book, chapter, verses] = key.split(".");
  const [from, to] = verses.split("-").map(Number);
  return { book, chapter: Number(chapter), from, to: to ?? from };
}

export function labelFor(key: VerseKey) {
  const { book, chapter, from, to } = parse(key);
  return `${names[codes.indexOf(book)] ?? book} ${chapter}:${from}${to > from ? `–${to}` : ""}`;
}

/** BSB text, only when the whole target is inside a sample chapter. */
export function textFor(key: VerseKey) {
  const { book, chapter, from, to } = parse(key);
  const loaded = chapterIn("bsb", book);
  if (!loaded || loaded.number !== chapter) return null;
  const verses = loaded.verses.filter((v) => v.number >= from && v.number <= to);
  return verses.length ? verses.map((v) => v.text).join(" ") : null;
}

/** Published references from one verse (its first verse, for a range), highest score first. */
export function referencesFrom(key: VerseKey): Reference[] {
  const { book, chapter, from } = parse(key);
  return (bySource.get(`${book}.${chapter}.${from}`) ?? [])
    .map((t) => {
      const target = `${t.book}.${t.chapter}.${t.verse}${t.endVerse ? `-${t.endVerse}` : ""}`;
      return { key: target, label: labelFor(target), score: t.score ?? null };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}
