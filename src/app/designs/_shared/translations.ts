import bsbActs from "../_data/bsb/ACT-10.json";
import bsbDeut from "../_data/bsb/DEU-14.json";
import bsbLev from "../_data/bsb/LEV-11.json";
import bsbMark from "../_data/bsb/MRK-7.json";
import bsbRom from "../_data/bsb/ROM-14.json";
import kjvActs from "../_data/kjv/ACT-10.json";
import kjvDeut from "../_data/kjv/DEU-14.json";
import kjvLev from "../_data/kjv/LEV-11.json";
import kjvMark from "../_data/kjv/MRK-7.json";
import kjvRom from "../_data/kjv/ROM-14.json";
import webActs from "../_data/web/ACT-10.json";
import webDeut from "../_data/web/DEU-14.json";
import webLev from "../_data/web/LEV-11.json";
import webMark from "../_data/web/MRK-7.json";
import webRom from "../_data/web/ROM-14.json";
import { toChapter } from "./scripture";

export const translations = {
  bsb: { code: "BSB", name: "Berean Standard Bible" },
  kjv: { code: "KJV", name: "King James Version" },
  web: { code: "WEB", name: "World English Bible" },
} as const;

export type TranslationId = keyof typeof translations;
export const translationIds = Object.keys(translations) as TranslationId[];

export const books = [
  { id: "LEV", slug: "leviticus", chapter: 11 },
  { id: "DEU", slug: "deuteronomy", chapter: 14 },
  { id: "MRK", slug: "mark", chapter: 7 },
  { id: "ACT", slug: "acts", chapter: 10 },
  { id: "ROM", slug: "romans", chapter: 14 },
] as const;

const raw = {
  bsb: [bsbLev, bsbDeut, bsbMark, bsbActs, bsbRom],
  kjv: [kjvLev, kjvDeut, kjvMark, kjvActs, kjvRom],
  web: [webLev, webDeut, webMark, webActs, webRom],
};

type Chapter = ReturnType<typeof toChapter>;

const loaded = Object.fromEntries(
  translationIds.map((id) => [
    id,
    Object.fromEntries(raw[id].map((file) => {
      const chapter = toChapter(file);
      return [chapter.id, chapter];
    })),
  ]),
) as Record<TranslationId, Record<string, Chapter>>;

export function chapterIn(translation: TranslationId, bookId: string) {
  return loaded[translation][bookId];
}

export function verseText(translation: TranslationId, bookId: string, number: number) {
  return chapterIn(translation, bookId).verses.find((v) => v.number === number)?.text;
}

/** Every verse number any translation uses in this chapter. */
export function allNumbers(bookId: string) {
  const numbers = translationIds.flatMap((id) => chapterIn(id, bookId).verses.map((v) => v.number));
  return [...new Set(numbers)].sort((a, b) => a - b);
}

/**
 * Why a translation has no text at a number. Hand-written for the two cases in
 * the sample, using only what the translations' own footnotes say. The app
 * takes this from explicit verse mappings (Phase 2).
 */
export function missingReason(translation: TranslationId, bookId: string, number: number) {
  const code = translations[translation].code;
  if (bookId === "MRK" && number === 16) {
    return {
      title: `Mark 7:16 is not in the ${code} text`,
      note:
        translation === "bsb"
          ? "BSB footnote: “BYZ and TR include 16 If anyone has ears to hear, let him hear.” BYZ and TR are Greek text traditions."
          : "This translation has no text at this verse number.",
    };
  }
  if (bookId === "ROM" && number >= 24 && number <= 26) {
    return {
      title: `The ${code} has no Romans 14:${number}`,
      note: "WEB footnote: “TR places verses 24-26 after Romans 16:24 as verses 25-27.” Romans 16 is not in this prototype.",
    };
  }
  return {
    title: `The ${code} has no verse ${number} here`,
    note: "No mapping to another verse is recorded.",
  };
}

export function chapterHref(translation: TranslationId, bookId: string, verse?: number) {
  const book = books.find((b) => b.id === bookId)!;
  return `/designs/bible/${translation}/${book.slug}/${book.chapter}${verse ? `#verse-${verse}` : ""}`;
}

export function compareHref(bookId: string, from?: number, to?: number, ids: readonly string[] = translationIds) {
  const book = books.find((b) => b.id === bookId)!;
  const params = new URLSearchParams();
  if (from) params.set("verses", to && to !== from ? `${from}-${to}` : String(from));
  params.set("translations", ids.join(","));
  return `/designs/compare/${book.slug}/${book.chapter}?${params.toString().replace(/%2C/g, ",")}`;
}
