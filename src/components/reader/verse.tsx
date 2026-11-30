import { cn } from "@/lib/utils";

import type { ReaderItem } from "./chapter-items";
import { verseAnchor } from "./missing-verses";

type VerseItem = Extract<ReaderItem, { type: "verse" }>;

/** A verse number that links to itself, followed by the verse's lines. */
export function Verse({
  item,
  selected,
  onPick,
}: {
  item: VerseItem;
  selected: boolean;
  /** `byKeyboard` is true when the link was used without a pointer. */
  onPick: (byKeyboard: boolean) => void;
}) {
  const number = (
    <a
      href={`#verse-${item.number}`}
      onClick={(event) => onPick(event.detail === 0)}
      aria-label={`Verse ${item.number}, link`}
      aria-current={selected ? "true" : undefined}
      className="mr-0.5 inline-block min-w-6 rounded text-center align-super font-sans text-xs leading-6 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {item.number}
    </a>
  );
  const first = item.lines.findIndex((line) => line.kind === "text");
  return (
    <span id={`verse-${item.number}`} className={verseAnchor}>
      {item.also.map((n) => (
        <span key={n} id={`verse-${n}`} className={verseAnchor} />
      ))}
      {item.lines.map((line, index) => {
        if (line.kind === "title") {
          return (
            <span key={index} className="mb-2 block italic">
              {line.text}
            </span>
          );
        }
        const words = selected ? (
          <mark className="box-decoration-clone bg-mark text-inherit">
            {line.text}
          </mark>
        ) : (
          line.text
        );
        return (
          <span
            key={index}
            className={cn(
              line.poem && "block",
              line.poem === 2 && "pl-6",
              (line.poem ?? 0) > 2 && "pl-12",
            )}
          >
            {line.breakBefore && !line.poem && <br />}
            {index === first && number}
            {words}{" "}
          </span>
        );
      })}
    </span>
  );
}
