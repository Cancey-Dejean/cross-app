import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { ChapterData, ReaderItem } from "./chapter-items";
import { MissingVerses } from "./missing-verses";
import { Verse } from "./verse";

type VerseItem = Extract<ReaderItem, { type: "verse" }>;

/**
 * A chapter's headings, verses and gaps, in the scripture type. The reader and
 * the search reading pane both draw chapters with it.
 */
export function ChapterBody({
  data,
  items,
  target,
  marked,
  numberLinks = true,
  onPick,
  className,
}: {
  data: ChapterData;
  items: ReaderItem[];
  /** The targeted verse number, or null: a gap that covers it is outlined. */
  target: number | null;
  /** Whether a verse's text is marked. */
  marked: (item: VerseItem) => boolean;
  /** Verse numbers link to themselves, as in the reader. */
  numberLinks?: boolean;
  /** Called when a verse number link is used. */
  onPick?: (item: VerseItem, byKeyboard: boolean) => void;
  className?: string;
}): ReactNode {
  return (
    <div className={cn("mt-6 font-scripture text-lg leading-9", className)}>
      {items.map((item) => {
        switch (item.type) {
          case "heading":
            return (
              <h2 key={item.key} className="mt-6 mb-2 font-sans text-sm font-semibold text-muted-foreground">
                {item.text}
              </h2>
            );
          case "subtitle":
            return (
              <p key={item.key} className="mb-2 italic">
                {item.text}
              </p>
            );
          case "paragraphBreak":
            return <span key={item.key} className="block h-3" />;
          case "missing":
            return (
              <MissingVerses key={item.key} item={item} data={data} target={target} />
            );
          case "verse":
            return (
              <Verse
                key={item.key}
                item={item}
                selected={marked(item)}
                numberLink={numberLinks}
                onPick={(byKeyboard) => onPick?.(item, byKeyboard)}
              />
            );
        }
      })}
    </div>
  );
}
