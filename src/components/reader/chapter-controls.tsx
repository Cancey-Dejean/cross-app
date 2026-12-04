"use client";

import { chapterHref, type ChapterData } from "./chapter-items";
import { ChapterPicker, type Book } from "./chapter-picker";
import { CompareLink } from "./compare-link";
import { TranslationSwitch } from "./translation-switch";

/** The pinned bar: book, chapter, translation and Compare. */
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
  return (
    <section
      aria-label="Chapter controls"
      className="sticky top-0 z-20 border-b border-border bg-card px-4 py-2"
    >
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
        <ChapterPicker
          books={books}
          book={book}
          chapter={chapter}
          hrefFor={(slug, number) => chapterHref(translation, slug, number)}
        />
        <TranslationSwitch
          translations={translations}
          translation={translation}
          book={book}
          chapter={chapter}
          counterparts={counterparts}
        />
        <CompareLink book={book} chapter={chapter} counterparts={counterparts} />
      </div>
    </section>
  );
}
