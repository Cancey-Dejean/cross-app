import acts10 from "../_data/bsb/ACT-10.json";
import deut14 from "../_data/bsb/DEU-14.json";
import lev11 from "../_data/bsb/LEV-11.json";
import mark7 from "../_data/bsb/MRK-7.json";
import romans14 from "../_data/bsb/ROM-14.json";

type RawChapter = {
  book: { id: string; name: string; order: number };
  chapter: {
    number: number;
    content: { type: string; number?: number; content?: unknown[] }[];
  };
};

export type Verse = { number: number; text: string };
export type Section = { heading: string | null; verses: Verse[] };

/** Keeps verse text only. Footnote markers and layout markers are dropped. */
function toText(parts: unknown[]) {
  return parts
    .map((part) => {
      if (typeof part === "string") return part;
      const text = (part as { text?: string }).text;
      return text ?? "";
    })
    .filter(Boolean)
    .join(" ")
    // The KJV source marks paragraphs with a pilcrow; it is not verse text.
    .replace(/¶/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function toChapter(file: unknown) {
  const raw = file as RawChapter;
  const sections: Section[] = [];
  for (const block of raw.chapter.content) {
    if (block.type === "heading") {
      sections.push({ heading: toText(block.content ?? []), verses: [] });
    } else if (block.type === "verse") {
      if (!sections.length) sections.push({ heading: null, verses: [] });
      sections.at(-1)!.verses.push({
        number: block.number!,
        text: toText(block.content ?? []),
      });
    }
  }
  return {
    id: raw.book.id,
    book: raw.book.name,
    order: raw.book.order,
    number: raw.chapter.number,
    sections,
    verses: sections.flatMap((s) => s.verses),
  };
}

export const chapters = Object.fromEntries(
  [lev11, deut14, mark7, acts10, romans14].map((raw) => {
    const chapter = toChapter(raw);
    return [chapter.id, chapter];
  }),
);

export type Passage = {
  id: string;
  bookId: string;
  from: number;
  to: number;
  /** True when the passage text itself names pigs. Not a theological judgment. */
  namesPigs: boolean;
};

/** Hand-picked from the plan's example query. No search or ranking is running. */
export const samplePassages: Passage[] = [
  { id: "lev", bookId: "LEV", from: 7, to: 8, namesPigs: true },
  { id: "deu", bookId: "DEU", from: 8, to: 8, namesPigs: true },
  { id: "mrk", bookId: "MRK", from: 18, to: 23, namesPigs: false },
  { id: "act", bookId: "ACT", from: 9, to: 16, namesPigs: false },
  { id: "rom", bookId: "ROM", from: 1, to: 4, namesPigs: false },
];

export const exampleQuestion = "What does the Bible say about eating pork?";

export function reference(p: Passage) {
  const c = chapters[p.bookId];
  return `${c.book} ${c.number}:${p.from}${p.to > p.from ? `–${p.to}` : ""}`;
}

export function versesOf(p: Passage) {
  return chapters[p.bookId].verses.filter(
    (v) => v.number >= p.from && v.number <= p.to,
  );
}
