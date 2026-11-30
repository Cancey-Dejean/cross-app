/**
 * Requests to the Free Use Bible API. Addresses are built here from approved
 * codes and checked numbers; links inside a response are never followed.
 */
import { API_ORIGIN, requireApproved } from "./allowlist";
import { findBook } from "./books";
import { PayloadError } from "./parse";
import { FetchError } from "./retry";

const TIMEOUT_MS = 30_000;
const MAX_BYTES = 900_000;

export function booksUrl(code: string) {
  return `${API_ORIGIN}/api/${requireApproved(code).code}/books.json`;
}

export function chapterUrl(code: string, bookKey: string, chapter: number) {
  if (!findBook(bookKey) || !Number.isInteger(chapter) || chapter < 1) {
    throw new Error(`"${bookKey} ${chapter}" is not a chapter`);
  }
  return `${API_ORIGIN}/api/${requireApproved(code).code}/${bookKey}/${chapter}.json`;
}

export async function fetchText(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      throw new FetchError(
        `HTTP ${response.status} for ${url}`,
        response.status === 429 || response.status >= 500,
        retryAfter > 0 ? retryAfter * 1000 : undefined,
      );
    }
    const body = await response.text();
    if (body.length > MAX_BYTES) {
      throw new FetchError(`Response too large for ${url}`, false);
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export type ChapterRef = { bookKey: string; number: number };

/**
 * Lists the chapters to import from a `books.json` response. A book outside the
 * supported canon is an error, not something to skip.
 */
export function chaptersFrom(payload: unknown, only?: string[]): ChapterRef[] {
  const books = (payload as { books?: unknown } | null)?.books;
  if (!Array.isArray(books) || !books.length) {
    throw new PayloadError("books.json has no books");
  }
  const refs: ChapterRef[] = [];
  const found = new Set<string>();
  for (const raw of books) {
    const book = raw as {
      id?: unknown;
      numberOfChapters?: unknown;
      firstChapterNumber?: unknown;
    };
    if (typeof book.id !== "string" || !findBook(book.id)) {
      throw new PayloadError(`book "${String(book.id)}" is not in the supported canon`);
    }
    const first = book.firstChapterNumber ?? 1;
    const count = book.numberOfChapters;
    if (first !== 1 || !Number.isInteger(count) || (count as number) < 1 || (count as number) > 150) {
      throw new PayloadError(`book "${book.id}" has unexpected chapter numbers`);
    }
    found.add(book.id);
    if (only && !only.includes(book.id)) continue;
    for (let number = 1; number <= (count as number); number++) {
      refs.push({ bookKey: book.id, number });
    }
  }
  const missing = only?.filter((key) => !found.has(key));
  if (missing?.length) {
    throw new PayloadError(`the source does not list: ${missing.join(", ")}`);
  }
  return refs;
}
