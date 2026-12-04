/**
 * Where each verse on a reader page is in the other translations. It goes
 * through the canonical verse (ADR 0003), never the verse number, so switching
 * translation keeps the reference when a mapping exists and can say when one
 * does not.
 */
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { findBook } from "./ingest/books";
import { parseCanonicalKey } from "./ingest/versification";

/** A canonical verse's text in one translation, by that translation's reference. */
export type Holder = { translationId: Id<"translations">; sourceReference: string };

/** One verse of the page, as another translation has it. */
export type Place = {
  /** The translation's slug and short name. */
  translation: string;
  shortName: string;
  book: string;
  bookTitle: string;
  chapter: number;
  /**
   * The verse to target there: the translation's own number, or, when it has
   * no text, the number of the note that says so. Null when that number is
   * another verse there, so no address names the gap.
   */
  verse: number | null;
  /** The translation has no text for this canonical verse. */
  missing: boolean;
};

/** Every place a page anchor (`#verse-N`) has in the other translations. */
export type Counterpart = {
  anchor: number;
  /** The canonical verse at the anchor, which the comparison numbers its rows by. */
  canonical: { book: string; chapter: number; verse: number };
  places: Place[];
};

const numberOf = (reference: string) => parseCanonicalKey(reference).verse;

export async function counterpartsOf(
  ctx: QueryCtx,
  page: {
    current: Doc<"translations">;
    /** Readable translations, in allowlist order. */
    translations: Doc<"translations">[];
    /** The canonical verses of the page's chapter. */
    canonical: Doc<"verses">[];
    /** Holders of those canonical verses, readable translations only. */
    holders: Map<Id<"verses">, Holder[]>;
    /** The page translation's own verse texts, by source reference. */
    texts: Map<string, Doc<"verseTexts">>;
    /** The page translation's own verse numbers, in page order. */
    own: string[];
    /** A translation's chapter layout, or null. Shared with the caller's cache. */
    contentOf: (
      translation: Doc<"translations">,
      bookKey: string,
      chapter: number,
    ) => Promise<Doc<"chapterContents"> | null>;
  },
): Promise<Counterpart[]> {
  const { current, translations, canonical, texts, contentOf } = page;
  const holders = new Map(page.holders);
  const ownNumbers = new Set(page.own.map(numberOf));

  // An own verse lands on the first canonical verse its text maps to. A number
  // with no own verse (a gap note, or a number a combined verse covers) is the
  // canonical verse of that number.
  const anchors = new Map<number, Doc<"verses">>();
  for (const reference of page.own) {
    const text = texts.get(reference);
    if (!text) continue;
    const first = await ctx.db
      .query("verseMappings")
      .withIndex("by_verseText_and_order", (q) => q.eq("verseTextId", text._id))
      .first();
    const verse = first && (await ctx.db.get(first.verseId));
    if (verse) anchors.set(numberOf(reference), verse);
  }
  for (const verse of canonical) {
    const number = Number(verse.label);
    if (!ownNumbers.has(number) && !anchors.has(number)) anchors.set(number, verse);
  }

  async function holdersOf(verse: Doc<"verses">) {
    const known = holders.get(verse._id);
    if (known) return known;
    const found: Holder[] = [];
    const mappings = await ctx.db
      .query("verseMappings")
      .withIndex("by_verse_and_order", (q) => q.eq("verseId", verse._id))
      .collect();
    for (const mapping of mappings) {
      const row = await ctx.db.get(mapping.verseTextId);
      if (row && translations.some((t) => t._id === row.translationId)) {
        found.push({ translationId: row.translationId, sourceReference: row.sourceReference });
      }
    }
    holders.set(verse._id, found);
    return found;
  }

  async function placeIn(translation: Doc<"translations">, verse: Doc<"verses">): Promise<Place> {
    const held = (await holdersOf(verse)).find((h) => h.translationId === translation._id);
    const where = parseCanonicalKey(held?.sourceReference ?? verse.key);
    const book = findBook(where.bookKey)!;
    let target: number | null = where.verse;
    if (!held) {
      // Only a page without its own verse of this number shows the gap note.
      const content = await contentOf(translation, where.bookKey, where.chapter);
      const taken = content?.blocks.some(
        (b) => b.type === "verse" && numberOf(b.sourceReference) === where.verse,
      );
      if (taken) target = null;
    }
    return {
      translation: translation.slug,
      shortName: translation.shortName,
      book: book.slug,
      bookTitle: book.title,
      chapter: where.chapter,
      verse: target,
      missing: !held,
    };
  }

  const others = translations.filter((t) => t._id !== current._id);
  const result: Counterpart[] = [];
  for (const [anchor, verse] of [...anchors].sort(([a], [b]) => a - b)) {
    const places = [];
    for (const translation of others) places.push(await placeIn(translation, verse));
    const key = parseCanonicalKey(verse.key);
    const canonical = { book: findBook(key.bookKey)!.slug, chapter: key.chapter, verse: key.verse };
    result.push({ anchor, canonical, places });
  }
  return result;
}
