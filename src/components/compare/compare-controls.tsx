"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

import { ChapterPicker, type Book } from "@/components/reader/chapter-picker";

import { compareHref } from "../../../convex/lib/links";
import { stateHref, type CompareData } from "./compare-state";

// Verse menus: 44px tall for touch, 36px and smaller text on wide screens.
const select =
  "h-11 rounded-lg border border-input bg-card px-2 text-base text-card-foreground lg:h-9 lg:text-sm";

// Labels and checkboxes keep a 44px touch target, 36px on wide screens.
const option = "flex min-h-11 items-center gap-2 text-sm lg:min-h-9";

type View = { from: number; to: number; chosen: string[] };

/**
 * Chapter, verse range and translations. The range and translations replace
 * the address, so Back leaves the comparison; a new chapter is a new entry.
 */
export function CompareControls({
  books,
  numbers,
  translations,
  book,
  chapter,
  from,
  to,
  chosen,
}: {
  books: Book[];
  /** The chapter's verse numbers, in order. */
  numbers: number[];
  /** Every translation that has the chapter. */
  translations: CompareData["translations"];
  /** The book's slug. */
  book: string;
  chapter: number;
  from: number;
  to: number;
  /** Slugs of the translations shown. At least one stays chosen. */
  chosen: string[];
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // Shows a choice at once, while the server renders the new rows.
  const [view, setView] = useOptimistic<View>({ from, to, chosen });
  const page = { book, chapter, numbers, available: translations.map((t) => t.slug) };
  const whole = view.from === numbers[0] && view.to === numbers.at(-1);

  function go(next: View) {
    startTransition(() => {
      setView(next);
      router.replace(stateHref(page, next, next.chosen), { scroll: false });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ChapterPicker
          books={books}
          book={book}
          chapter={chapter}
          hrefFor={(slug, number) =>
            compareHref(slug, number, null, view.chosen.length < page.available.length ? view.chosen : undefined)
          }
        />
      </div>
      <label className={option}>
        From verse
        <select
          className={select}
          value={view.from}
          onChange={(e) => {
            const n = Number(e.target.value);
            go({ ...view, from: n, to: Math.max(view.to, n) });
          }}
        >
          {numbers.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className={option}>
        To
        <select
          className={select}
          value={view.to}
          onChange={(e) => {
            const n = Number(e.target.value);
            go({ ...view, from: Math.min(view.from, n), to: n });
          }}
        >
          {numbers.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {!whole && (
        <button
          type="button"
          // Reads as a link: it widens the range, it doesn't submit anything.
          className="min-h-11 text-sm font-medium text-primary underline underline-offset-4 lg:min-h-9"
          onClick={() => go({ ...view, from: numbers[0], to: numbers.at(-1)! })}
        >
          Whole chapter
        </button>
      )}
      <fieldset className="flex flex-wrap items-center gap-x-4">
        <legend className="sr-only">Translations to compare (at least one)</legend>
        {translations.map((t) => {
          const on = view.chosen.includes(t.slug);
          return (
            <label key={t.slug} className={option}>
              <input
                type="checkbox"
                // 20px box in the primary color.
                className="size-5 accent-(--primary)"
                checked={on}
                disabled={on && view.chosen.length === 1}
                aria-label={`${t.shortName}, ${t.name}`}
                onChange={() =>
                  go({
                    ...view,
                    chosen: page.available.filter((slug) =>
                      slug === t.slug ? !on : view.chosen.includes(slug),
                    ),
                  })
                }
              />
              {t.shortName}
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}
