"use client";

export type Book = { slug: string; title: string; chapters: number[] };

// 44px tall for touch, 36px on wide screens, in the card colors.
const select =
  "h-11 rounded-lg border border-input bg-card px-2 text-base font-semibold text-card-foreground lg:h-9";

/**
 * Book and chapter menus. Choosing either loads that chapter's page, so each
 * choice is its own history entry.
 */
export function ChapterPicker({
  books,
  book,
  chapter,
  hrefFor,
}: {
  books: Book[];
  /** The book's slug. */
  book: string;
  chapter: number;
  /** The page for a book and chapter, such as the reader's or the comparison's. */
  hrefFor: (book: string, chapter: number) => string;
}) {
  const chapters = books.find((b) => b.slug === book)?.chapters ?? [chapter];
  const go = (slug: string, number: number) => window.location.assign(hrefFor(slug, number));
  return (
    <>
      <label>
        <span className="sr-only">Book</span>
        <select
          className={select}
          value={book}
          onChange={(event) => {
            const next = books.find((b) => b.slug === event.target.value);
            if (next) go(next.slug, next.chapters[0]);
          }}
        >
          {books.map((b) => (
            <option key={b.slug} value={b.slug}>
              {b.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Chapter</span>
        <select
          className={select}
          value={chapter}
          onChange={(event) => go(book, Number(event.target.value))}
        >
          {chapters.map((number) => (
            <option key={number} value={number}>
              {number}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
