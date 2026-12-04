"use client";

import { cva } from "class-variance-authority";

import { switchHref, type ChapterData } from "./chapter-items";
import { useTargetVerse } from "./use-target-verse";

// The outlined group that holds the translations side by side.
const switchClass = "flex rounded-lg border border-input p-0.5";

const optionVariants = cva(
  // 40px tall for touch, 32px on wide screens, with a light fill on hover.
  "inline-flex min-h-10 min-w-12 items-center justify-center rounded-md px-2 text-sm font-medium hover:bg-muted lg:min-h-8",
  {
    variants: {
      // The translation on screen is filled with the primary color.
      current: { true: "bg-primary text-primary-foreground hover:bg-primary" },
    },
  },
);

/**
 * BSB, WEB and so on. Each is a plain link to the same canonical verse in that
 * translation, so Back returns to the verse that was open.
 */
export function TranslationSwitch({
  translations,
  translation,
  book,
  chapter,
  counterparts,
}: {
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
  const target = useTargetVerse();
  return (
    <nav aria-label="Translation" className={switchClass}>
      {translations.map((t) => {
        const current = t.slug === translation;
        return (
          <a
            key={t.slug}
            href={switchHref({ book, chapter, counterparts }, t.slug, target)}
            aria-current={current ? "page" : undefined}
            aria-label={`${t.shortName}, ${t.name}`}
            className={optionVariants({ current })}
          >
            {t.shortName}
          </a>
        );
      })}
    </nav>
  );
}
