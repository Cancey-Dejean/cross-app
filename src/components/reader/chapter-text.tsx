"use client";

import { useState } from "react";

import { anchorsOf, chapterItems, type ChapterData } from "./chapter-items";
import { MissingVerses } from "./missing-verses";
import { useInitialVerseScroll, useTargetVerse } from "./use-target-verse";
import { Verse } from "./verse";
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
      <div className="mt-6 font-scripture text-lg leading-9">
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
              return <MissingVerses key={item.key} item={item} data={data} target={selected} />;
            case "verse":
              return (
                <Verse
                  key={item.key}
                  item={item}
                  selected={selected !== null && [item.number, ...item.also].includes(selected)}
                  onPick={(byKeyboard) => setKeyboardPick(byKeyboard ? item.number : null)}
                />
              );
          }
        })}
      </div>
      {selected !== null && (
        <VerseBar
          key={`${data.translation.slug}-${selected}`}
          label={`${data.book.name} ${data.chapter}:${selected}`}
          missing={selectedMissing}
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
