"use client";

import { cn } from "@/lib/utils";

import { chapterHref, type ChapterData } from "./chapter-items";
import { useTargetVerse } from "./use-target-verse";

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
}: {
  books: Book[];
  translations: ChapterData["translations"];
  translation: string;
  book: string;
  chapter: number;
}) {
  const target = useTargetVerse();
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
        <nav
          aria-label="Translation"
          className="flex rounded-lg border border-input p-0.5"
        >
          {translations.map((t) => (
            // A plain link: the same verse stays targeted in the new translation.
            <a
              key={t.slug}
              href={chapterHref(t.slug, book, chapter, target)}
              aria-current={t.slug === translation ? "page" : undefined}
              aria-label={`${t.shortName}, ${t.name}`}
              className={cn(
                "inline-flex min-h-10 min-w-12 items-center justify-center rounded-md px-2 text-sm font-medium hover:bg-muted lg:min-h-8",
                t.slug === translation &&
                  "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {t.shortName}
            </a>
          ))}
        </nav>
      </div>
    </section>
  );
}
