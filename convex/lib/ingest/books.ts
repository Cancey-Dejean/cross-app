/**
 * The 66-book canon both approved translations use, in order, with the source's
 * book codes. A book that is not listed (another canon) is rejected rather than
 * guessed. Slugs are the app's own.
 */
const table = `
GEN:Genesis EXO:Exodus LEV:Leviticus NUM:Numbers DEU:Deuteronomy JOS:Joshua
JDG:Judges RUT:Ruth 1SA:1_Samuel 2SA:2_Samuel 1KI:1_Kings 2KI:2_Kings
1CH:1_Chronicles 2CH:2_Chronicles EZR:Ezra NEH:Nehemiah EST:Esther JOB:Job
PSA:Psalms PRO:Proverbs ECC:Ecclesiastes SNG:Song_of_Songs ISA:Isaiah
JER:Jeremiah LAM:Lamentations EZK:Ezekiel DAN:Daniel HOS:Hosea JOL:Joel
AMO:Amos OBA:Obadiah JON:Jonah MIC:Micah NAM:Nahum HAB:Habakkuk
ZEP:Zephaniah HAG:Haggai ZEC:Zechariah MAL:Malachi MAT:Matthew MRK:Mark
LUK:Luke JHN:John ACT:Acts ROM:Romans 1CO:1_Corinthians 2CO:2_Corinthians
GAL:Galatians EPH:Ephesians PHP:Philippians COL:Colossians
1TH:1_Thessalonians 2TH:2_Thessalonians 1TI:1_Timothy 2TI:2_Timothy
TIT:Titus PHM:Philemon HEB:Hebrews JAS:James 1PE:1_Peter 2PE:2_Peter
1JN:1_John 2JN:2_John 3JN:3_John JUD:Jude REV:Revelation
`;

const OLD_TESTAMENT_BOOKS = 39;
export const CANON = "protestant-66";

export const books = table
  .trim()
  .split(/\s+/)
  .map((entry, index) => {
    const [key, name] = entry.split(":");
    const title = name.replaceAll("_", " ");
    return {
      key,
      title,
      slug: title.toLowerCase().replaceAll(" ", "-"),
      testament: index < OLD_TESTAMENT_BOOKS ? ("old" as const) : ("new" as const),
      order: index + 1,
      canon: CANON,
    };
  });

export function findBook(key: string) {
  return books.find((book) => book.key === key);
}

/**
 * How many chapters each book has, in canonical order, as both approved
 * translations number them (checked against the dev deployment's BSB and WEB
 * on 2026-12-09: 1,189 chapters, none missing). Kept apart from `books`, whose
 * entries are stored. Used to refuse impossible addresses (`src/proxy.ts`).
 */
const CHAPTERS = [
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31,
  12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21,
  28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22,
];

/** The number of chapters in a book of the canon, by its position (`order`). */
export function chapterCount(order: number): number | undefined {
  return CHAPTERS[order - 1];
}

/** Sorts verses across the whole canon. */
export function canonicalOrder(bookOrder: number, chapter: number, verse: number) {
  return bookOrder * 1_000_000 + chapter * 1_000 + verse;
}
