"use client";

import { useState } from "react";

import { ChapterBody } from "./chapter-body";
import {
  anchorsOf,
  chapterItems,
  compareHrefFor,
  exploreHrefFor,
  numberingNotes,
  type ChapterData,
} from "./chapter-items";
import { useInitialVerseScroll, useTargetVerse } from "./use-target-verse";
import { VerseBar } from "./verse-bar";

/** The chapter's text, with the targeted verse highlighted. */
export function ChapterText({ data }: { data: ChapterData }) {
  const target = useTargetVerse();
  useInitialVerseScroll();
  // Set when a verse is chosen by keyboard, so focus can move to its actions.
  const [keyboardPick, setKeyboardPick] = useState<number | null>(null);
  const items = chapterItems(data);
  const anchors = anchorsOf(items);
  const unknown = target !== null && !anchors.has(target);
  const selected = target !== null && !unknown ? target : null;
  const selectedMissing = items.some(
    (item) => item.type === "missing" && item.numbers.includes(selected ?? -1),
  );

  return (
    <>
      {unknown && (
        <p role="alert" className="mt-5 rounded-lg border border-dashed border-input p-4 text-sm">
          {data.book.name} {data.chapter} has no verse {target}. The chapter is
          shown from the start.
        </p>
      )}
      <ChapterBody
        data={data}
        items={items}
        target={selected}
        marked={(item) => selected !== null && [item.number, ...item.also].includes(selected)}
        onPick={(item, byKeyboard) => setKeyboardPick(byKeyboard ? item.number : null)}
      />
      {selected !== null && (
        <VerseBar
          key={`${data.translation.slug}-${selected}`}
          label={`${data.book.name} ${data.chapter}:${selected}`}
          notes={[
            ...(selectedMissing ? ["not in this translation"] : []),
            ...numberingNotes(data, selected),
          ]}
          compareHref={compareHrefFor(
            { book: data.book.slug, chapter: data.chapter, counterparts: data.counterparts },
            selected,
          )}
          exploreHref={exploreHrefFor(data.counterparts, selected)}
          takeFocus={keyboardPick === selected}
          onClear={() => {
            // Return focus to the verse that was selected.
            document
              .querySelector<HTMLElement>(`#verse-${selected} a[aria-label^="Verse"]`)
              ?.focus({ preventScroll: true });
            setKeyboardPick(null);
          }}
        />
      )}
    </>
  );
}
