import { cn } from "@/lib/utils";

import { chapterHref, type ChapterData, type ReaderItem } from "./chapter-items";

/** Clears the pinned bar when the browser jumps to a verse. */
export const verseAnchor = "scroll-mt-36 sm:scroll-mt-24";

/** One note covers a run of missing numbers, and every number links to it. */
export function MissingVerses({
  item,
  data,
  target,
}: {
  item: Extract<ReaderItem, { type: "missing" }>;
  data: ChapterData;
  target: number | null;
}) {
  const { numbers } = item;
  const targeted = target !== null && numbers.includes(target);
  const wanted = targeted ? target : numbers[0];
  const other = data.translations.find((t) => item.elsewhere.includes(t.slug));
  const range =
    numbers.length > 1 ? `${numbers[0]}–${numbers.at(-1)}` : `${numbers[0]}`;
  return (
    <aside
      id={`verse-${numbers[0]}`}
      className={cn(
        verseAnchor,
        "relative my-4 flex flex-col items-start gap-1 rounded-lg border border-dashed border-input bg-muted p-4 font-sans text-sm leading-6",
        targeted && "border-2 border-solid border-primary",
      )}
    >
      {numbers.slice(1).map((n) => (
        <span key={n} id={`verse-${n}`} className={cn("absolute top-0", verseAnchor)} />
      ))}
      <strong>
        The {data.translation.shortName} has no {data.book.name} {data.chapter}:
        {range}
      </strong>
      {other && (
        <a
          href={chapterHref(other.slug, data.book.slug, data.chapter, wanted)}
          className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-8"
        >
          Read verse {wanted} in the {other.shortName}
        </a>
      )}
    </aside>
  );
}
