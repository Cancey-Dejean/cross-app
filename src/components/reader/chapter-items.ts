/**
 * Turns a stored chapter into what the reader draws, in order. Verse numbers
 * are the translation's own. Pure, so it can be tested without a browser.
 */
import type { FunctionReturnType } from "convex/server";

import type { api } from "../../../convex/_generated/api";
import { joinParts, type Segment } from "../../../convex/lib/ingest/parse";
import { books } from "../../../convex/lib/ingest/books";
import { mayShowCrossReferences } from "../../../convex/lib/ingest/datasets";
import { chapterHref, compareHref, exploreHref } from "../../../convex/lib/links";

export { chapterHref };

export type ChapterData = NonNullable<FunctionReturnType<typeof api.reader.chapter>>;

export type Line = {
  /** `title` and `heading` lines are not part of the verse's text. */
  kind: "title" | "heading" | "text";
  /** Poetry indent level from the source. */
  poem?: number;
  /** The source asked for a break before this line. */
  breakBefore: boolean;
  text: string;
};

export type ReaderItem =
  | { type: "heading" | "subtitle"; text: string; key: string }
  | { type: "paragraphBreak"; key: string }
  | {
      type: "verse";
      number: number;
      /** Other numbers this text covers, such as in a combined verse. */
      also: number[];
      lines: Line[];
      key: string;
    }
  | {
      type: "missing";
      /** A run of numbers with no text here. */
      numbers: number[];
      elsewhere: string[];
      key: string;
    };

const STARTS_WITH_CLOSING = /^[”’)\]},.;:!?]/;

/** Groups a verse's parts into lines, following the source's layout. */
export function linesOf(segments: Segment[]): Line[] {
  const lines: Line[] = [];
  let broken = false;
  for (const part of segments) {
    if (part.type === "footnote") continue;
    if (part.type === "lineBreak") {
      broken = true;
      continue;
    }
    if (part.type === "heading") {
      lines.push({ kind: "heading", breakBefore: broken, text: part.text });
      broken = false;
      continue;
    }
    const kind = part.descriptive ? "title" : "text";
    const last = lines.at(-1);
    const continues =
      last &&
      !broken &&
      last.kind === kind &&
      (STARTS_WITH_CLOSING.test(part.text) || (!last.poem && !part.poem));
    if (continues) last.text = joinParts([last.text, part.text]);
    else {
      lines.push({
        kind,
        ...(part.poem ? { poem: part.poem } : {}),
        breakBefore: broken,
        text: part.text,
      });
    }
    broken = false;
  }
  return lines;
}

const numberOf = (sourceReference: string) =>
  Number(sourceReference.split(".")[2]);

export function chapterItems(data: ChapterData): ReaderItem[] {
  const verses = new Map(data.verses.map((v) => [v.sourceReference, v]));
  const own = new Set(
    data.blocks.flatMap((b) =>
      b.type === "verse" ? [numberOf(b.sourceReference)] : [],
    ),
  );
  // Canonical numbers with no text here and no verse of that number.
  const missing = data.numbers.filter(
    (n) => !n.sourceReference && !own.has(n.number),
  );

  const items: ReaderItem[] = [];
  let waiting: ReaderItem[] = [];
  let nextMissing = 0;

  function addMissingBelow(limit: number) {
    while (nextMissing < missing.length && missing[nextMissing].number < limit) {
      const run = [missing[nextMissing++]];
      while (
        nextMissing < missing.length &&
        missing[nextMissing].number === run.at(-1)!.number + 1 &&
        missing[nextMissing].number < limit
      ) {
        run.push(missing[nextMissing++]);
      }
      items.push({
        type: "missing",
        numbers: run.map((n) => n.number),
        elsewhere: run[0].elsewhere,
        key: `missing-${run[0].number}`,
      });
    }
  }

  data.blocks.forEach((block, index) => {
    if (block.type === "heading" || block.type === "subtitle") {
      waiting.push({ type: block.type, text: block.text, key: `b${index}` });
    } else if (block.type === "lineBreak") {
      waiting.push({ type: "paragraphBreak", key: `b${index}` });
    } else {
      const number = numberOf(block.sourceReference);
      // A note about a missing number comes before the next section's heading.
      addMissingBelow(number);
      items.push(...waiting);
      waiting = [];
      items.push({
        type: "verse",
        number,
        also: data.numbers
          .filter(
            (n) =>
              n.sourceReference === block.sourceReference &&
              n.number !== number &&
              !own.has(n.number),
          )
          .map((n) => n.number),
        lines: linesOf(verses.get(block.sourceReference)?.segments ?? []),
        key: block.sourceReference,
      });
    }
  });
  addMissingBelow(Infinity);
  return [...items, ...waiting];
}

/** Every verse number that has somewhere to land on this page. */
export function anchorsOf(items: ReaderItem[]) {
  return new Set(
    items.flatMap((item) =>
      item.type === "verse"
        ? [item.number, ...item.also]
        : item.type === "missing"
          ? item.numbers
          : [],
    ),
  );
}

export type Place = ChapterData["counterparts"][number]["places"][number];

/** Where the verse at `#verse-N` on this page is in another translation. */
export function placeIn(
  counterparts: ChapterData["counterparts"],
  anchor: number | null,
  translation: string,
): Place | undefined {
  return counterparts
    .find((c) => c.anchor === anchor)
    ?.places.find((p) => p.translation === translation);
}

/** Whether a place has the page's book, chapter and verse number. */
export const samePlace = (
  place: Place,
  page: { book: string; chapter: number },
  verse: number,
) => place.book === page.book && place.chapter === page.chapter && place.verse === verse;

/** The reader address of a place. */
export const placeHref = (place: Place) =>
  chapterHref(place.translation, place.book, place.chapter, place.verse);

/**
 * The translation switch's address: the same canonical verse in the other
 * translation. A number the page doesn't know keeps its number, so the other
 * translation can say it has no such verse.
 */
export function switchHref(
  page: { book: string; chapter: number; counterparts: ChapterData["counterparts"] },
  translation: string,
  target: number | null,
) {
  const place = placeIn(page.counterparts, target, translation);
  return place
    ? placeHref(place)
    : chapterHref(translation, page.book, page.chapter, target);
}

/** How the other translations differ at this verse, in words: gaps and other numbers. */
export function numberingNotes(data: ChapterData, anchor: number): string[] {
  const counterpart = data.counterparts.find((c) => c.anchor === anchor);
  return (counterpart?.places ?? []).flatMap((place) => {
    if (place.missing) return [`not in the ${place.shortName}`];
    return samePlace(place, { book: data.book.slug, chapter: data.chapter }, anchor)
      ? []
      : [`${place.bookTitle} ${place.chapter}:${place.verse} in the ${place.shortName}`];
  });
}

/**
 * The comparison for this page: the targeted verse's canonical verse, or the
 * whole chapter when no verse is targeted.
 */
export function compareHrefFor(
  page: { book: string; chapter: number; counterparts: ChapterData["counterparts"] },
  target: number | null,
) {
  const canonical = page.counterparts.find((c) => c.anchor === target)?.canonical;
  return canonical
    ? compareHref(canonical.book, canonical.chapter, { from: canonical.verse })
    : compareHref(page.book, page.chapter);
}

/**
 * The cross-reference graph from the targeted verse's canonical verse, or
 * `null` when it has none or no cross-reference may be shown.
 */
export function exploreHrefFor(
  counterparts: ChapterData["counterparts"],
  target: number | null,
) {
  const canonical = counterparts.find((c) => c.anchor === target)?.canonical;
  const book = canonical && books.find((b) => b.slug === canonical.book);
  if (!canonical || !book || !mayShowCrossReferences()) return null;
  return exploreHref(`${book.key}.${canonical.chapter}.${canonical.verse}`);
}
