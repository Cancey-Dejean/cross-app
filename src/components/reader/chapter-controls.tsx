"use client";

import { chapterHref, type ChapterData } from "./chapter-items";
import { TranslationSwitch } from "./translation-switch";

type Book = { slug: string; title: string; chapters: number[] };

const select =
  "h-11 rounded-lg border border-input bg-card px-2 text-base font-semibold text-card-foreground lg:h-9";

/** The pinned bar: book, chapter and translation. */
export function ChapterControls({
  books,
  translations,
  translation,
  book,
  chapter,
  counterparts,
}: {
  books: Book[];
  /** Translations that have this chapter. */
  translations: ChapterData["translations"];
  /** The slug of the translation on screen. */
  translation: string;
  /** The book's slug. */
  book: string;
  chapter: number;
  /** Where each verse of the page is in the other translations. */
  counterparts: ChapterData["counterparts"];
}) {
  const chapters = books.find((b) => b.slug === book)?.chapters ?? [chapter];
  const go = (slug: string, number: number) =>
    window.location.assign(chapterHref(translation, slug, number));

  return (
    <section
      aria-label="Chapter controls"
      className="sticky top-0 z-20 border-b border-border bg-card px-4 py-2"
    >
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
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
        <TranslationSwitch
          translations={translations}
          translation={translation}
          book={book}
          chapter={chapter}
          counterparts={counterparts}
        />
      </div>
    </section>
  );
}
