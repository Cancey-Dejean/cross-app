"use client";

import { compareHrefFor, type ChapterData } from "./chapter-items";
import { useTargetVerse } from "./use-target-verse";

/** Opens the comparison at the targeted verse, or of the whole chapter. */
export function CompareLink({
  book,
  chapter,
  counterparts,
}: {
  /** The book's slug. */
  book: string;
  chapter: number;
  /** Where each verse of the page is, including its canonical verse. */
  counterparts: ChapterData["counterparts"];
}) {
  const target = useTargetVerse();
  const known = counterparts.some((c) => c.anchor === target);
  return (
    <a
      href={compareHrefFor({ book, chapter, counterparts }, target)}
      // 44px tall for touch, 36px on wide screens, underlined on hover.
      className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-9"
    >
      Compare {known ? `verse ${target}` : "translations"}
    </a>
  );
}
