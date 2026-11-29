"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { chapters, type Passage } from "./scripture";

/** A whole chapter with the matched verses marked and scrolled into view. */
export function ChapterText({
  passage,
  markClassName,
  className,
  headingAs: Heading = "h3",
}: {
  passage: Passage;
  /** How a matched verse looks in this example. */
  markClassName: string;
  className?: string;
  headingAs?: "h2" | "h3";
}) {
  const chapter = chapters[passage.bookId];
  const first = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // Wait a frame so panes and sheets have their final size.
    const frame = requestAnimationFrame(() => {
      const verse = first.current;
      if (!verse) return;
      let box = verse.parentElement;
      while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) {
        box = box.parentElement;
      }
      if (!box || box === document.body || box === document.documentElement) {
        verse.scrollIntoView({ block: "center" });
        return;
      }
      // Move only the pane, so the page and its header stay put.
      const offset = verse.getBoundingClientRect().top - box.getBoundingClientRect().top;
      box.scrollTop += offset - box.clientHeight / 3;
    });
    return () => cancelAnimationFrame(frame);
  }, [passage.id]);

  return (
    <div className={cn("flex flex-col gap-6", className)}>
      {chapter.sections.map((section, index) => (
        <section key={index} className="flex flex-col gap-2">
          {section.heading && (
            <Heading className="font-(family-name:--font-ui) text-sm font-semibold text-muted-foreground">
              {section.heading}
            </Heading>
          )}
          <p className="text-pretty">
            {section.verses.map((verse) => {
              const marked = verse.number >= passage.from && verse.number <= passage.to;
              return (
                <span
                  key={verse.number}
                  id={`verse-${verse.number}`}
                  ref={verse.number === passage.from ? first : undefined}
                  className="scroll-mt-24"
                >
                  <sup className="mr-1 font-(family-name:--font-ui) text-[0.65em] text-muted-foreground">
                    {verse.number}
                  </sup>
                  {marked ? (
                    <mark className={cn("box-decoration-clone text-inherit", markClassName)}>
                      {verse.text}
                    </mark>
                  ) : (
                    verse.text
                  )}{" "}
                </span>
              );
            })}
          </p>
        </section>
      ))}
    </div>
  );
}
