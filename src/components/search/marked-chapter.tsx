"use client";

import { useQuery } from "convex/react";
import { useEffect, useRef } from "react";

import { ChapterBody } from "@/components/reader/chapter-body";
import { chapterItems } from "@/components/reader/chapter-items";

import { api } from "../../../convex/_generated/api";
import type { SearchHit } from "../../../convex/lib/search/hits";
import { LoadingPane } from "./loading";

/**
 * Scrolls the nearest scrolling box so the first marked verse sits a third of
 * the way down, without moving the page or its header.
 */
function useScrollToMark(box: React.RefObject<HTMLDivElement | null>, ready: boolean, key: string) {
  useEffect(() => {
    if (!ready) return;
    // Wait a frame so panes and panels have their final size.
    const frame = requestAnimationFrame(() => {
      const mark = box.current?.querySelector("mark");
      if (!mark) return;
      let scroller = mark.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
        scroller = scroller.parentElement;
      }
      if (!scroller || scroller === document.body || scroller === document.documentElement) {
        mark.scrollIntoView({ block: "center" });
        return;
      }
      const offset = mark.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop += offset - scroller.clientHeight / 3;
    });
    return () => cancelAnimationFrame(frame);
  }, [box, ready, key]);
}

/** A result's whole chapter, with the result's verses marked. */
export function MarkedChapter({ hit }: { hit: SearchHit }) {
  const data = useQuery(api.reader.chapter, {
    translation: hit.translation.slug,
    book: hit.chapter.book,
    chapter: hit.chapter.number,
  });
  const box = useRef<HTMLDivElement>(null);
  useScrollToMark(box, Boolean(data), hit.key);

  if (data === undefined) return <LoadingPane />;
  if (data === null) {
    return <p className="text-sm text-muted-foreground">This chapter isn’t available to read here.</p>;
  }
  const { from, to } = hit.marked;
  const inRange = (n: number) => n >= from && (to === null || n <= to);
  return (
    <div ref={box}>
      <ChapterBody
        data={data}
        items={chapterItems(data)}
        target={from}
        marked={(item) => [item.number, ...item.also].some(inRange)}
        numberLinks={false}
        className="mt-0"
      />
    </div>
  );
}
