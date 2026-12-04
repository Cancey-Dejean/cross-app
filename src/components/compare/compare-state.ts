/**
 * What the comparison's address asks for: a verse range and translations.
 * Pure, so it can be tested without a browser.
 */
import type { FunctionReturnType } from "convex/server";

import type { api } from "../../../convex/_generated/api";
import { compareHref } from "../../../convex/lib/links";

export type CompareData = NonNullable<FunctionReturnType<typeof api.compare.chapter>>;
export type CompareCell = CompareData["rows"][number]["cells"][number];

/** The rows to show. `invalid` is set when the address named no such range. */
export type Range = { from: number; to: number; whole: boolean; invalid: boolean };

/** `verses=14-18` or `verses=16`, checked against the chapter's rows. */
export function rangeOf(verses: string | undefined, numbers: number[]): Range {
  const first = numbers[0];
  const last = numbers.at(-1)!;
  const match = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(verses ?? "");
  const from = match ? Number(match[1]) : first;
  const to = match ? Number(match[2] ?? match[1]) : last;
  const invalid =
    verses !== undefined &&
    (!match || !numbers.includes(from) || !numbers.includes(to) || to < from);
  if (invalid) return { from: first, to: last, whole: true, invalid };
  return { from, to, whole: from === first && to === last, invalid };
}

/**
 * `translations=bsb,web`, in the page's column order. Unknown names are
 * ignored; with none left, every translation is shown.
 */
export function chosenOf(param: string | undefined, available: string[]) {
  const asked = param?.split(",") ?? [];
  const chosen = available.filter((slug) => asked.includes(slug));
  return chosen.length ? chosen : available;
}

/** The address for a change of range or translations on this page. */
export function stateHref(
  page: { book: string; chapter: number; numbers: number[]; available: string[] },
  range: { from: number; to: number },
  chosen: string[],
) {
  const whole = range.from === page.numbers[0] && range.to === page.numbers.at(-1);
  const all = chosen.length === page.available.length;
  return compareHref(page.book, page.chapter, whole ? null : range, all ? undefined : chosen);
}

/** "Mark 7", "Mark 7:16" or "Mark 7:14–18". */
export function rangeLabel(data: CompareData, range: Range) {
  const name = `${data.book.title} ${data.chapter}`;
  if (range.whole) return name;
  return range.to > range.from ? `${name}:${range.from}–${range.to}` : `${name}:${range.from}`;
}

/** Where a cell's text is printed, in words, when it isn't the row's number. */
export function ownReference(data: CompareData, number: number, cell: CompareCell) {
  if (cell.kind !== "text") return null;
  const { own } = cell;
  const same = own.book === data.book.slug && own.chapter === data.chapter && own.verse === number;
  return same ? null : `${own.bookTitle} ${own.chapter}:${own.verse}`;
}
