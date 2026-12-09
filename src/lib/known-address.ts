/**
 * Whether a reader, compare or explore address could name a page at all. The
 * proxy checks this before a page renders, because with Cache Components a
 * page's own `notFound()` runs after the response has started with status 200
 * (see the reader's page). Only the canon and the allowlist are checked, both
 * fixed in code; nothing is fetched. An address that passes may still find
 * nothing stored, and that page says so with status 200 and `noindex`.
 *
 * Addresses with another number of segments are left alone: no page matches
 * them, so Next.js already answers 404, and internal requests are not touched.
 */
import { approvedTranslations } from "../../convex/lib/ingest/allowlist";
import { books, chapterCount } from "../../convex/lib/ingest/books";

/** Chapter and verse numbers as the pages accept them: no sign, no leading zero. */
const NUMBER = /^[1-9]\d{0,2}$/;
/** The longest chapter of the canon, Psalm 119. */
const MOST_VERSES = 176;

const translationSlugs = new Set<string>(approvedTranslations.map((t) => t.slug));

function chapterIn(order: number, chapter: string): boolean {
  return NUMBER.test(chapter) && Number(chapter) <= (chapterCount(order) ?? 0);
}

function bookChapter(slug: string, chapter: string): boolean {
  const book = books.find((b) => b.slug === slug);
  return Boolean(book && chapterIn(book.order, chapter));
}

/** A verse key such as `MRK.7.19`. */
function verseKey(key: string): boolean {
  const [code, chapter, verse, ...rest] = key.split(".");
  const book = books.find((b) => b.key === code);
  return (
    rest.length === 0 &&
    Boolean(book && chapterIn(book.order, chapter ?? "")) &&
    NUMBER.test(verse ?? "") &&
    Number(verse) <= MOST_VERSES
  );
}

/** False only for an address of a reader, compare or explore page that cannot exist. */
export function isKnownAddress(pathname: string): boolean {
  let segments: string[];
  try {
    segments = pathname.split("/").slice(1).map(decodeURIComponent);
  } catch {
    return true; // Malformed; Next.js answers it.
  }
  const [section, ...rest] = segments;
  if (section === "bible" && rest.length === 3) {
    const [translation, book, chapter] = rest;
    return translationSlugs.has(translation) && bookChapter(book, chapter);
  }
  if (section === "compare" && rest.length === 2) return bookChapter(rest[0], rest[1]);
  if (section === "explore" && rest.length === 1) return verseKey(rest[0]);
  return true;
}
