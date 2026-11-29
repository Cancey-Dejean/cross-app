"use client";

import { useSyncExternalStore } from "react";
import { chapters, samplePassages, type Passage } from "../_shared/scripture";
import { isSampleQuery } from "../_shared/use-flow";

/**
 * Prototype URL state. In the app, "" is `/` and "#search?…" is `/search?…`.
 * Keys: q query · t testament · b book · p passage · read panel open (narrow screens)
 * all show every result · demo forced state
 */
export type Params = Partial<
  Record<"q" | "t" | "b" | "p" | "read" | "all" | "demo", string>
>;

export function href(params: Params) {
  const entries = Object.entries(params).filter(([, value]) => value);
  return `#search?${new URLSearchParams(entries as [string, string][])}`;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useParams(): Params {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  return Object.fromEntries(new URLSearchParams(hash.split("?")[1] ?? ""));
}

const wideQuery = "(min-width: 64rem)";

export function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(wideQuery);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(wideQuery).matches,
    () => true,
  );
}

export type Outcome =
  | { kind: "results"; mode: "hybrid" | "keyword" | "reference"; passages: Passage[] }
  | { kind: "no-results" }
  | { kind: "bad-reference"; message: string }
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "limited" };

/** Stands in for the search service. Nothing here searches or ranks. */
export function outcomeFor(query: string, demo?: string): Outcome {
  if (demo === "loading" || demo === "error" || demo === "limited") return { kind: demo };

  const reference = /^\s*([1-3]?\s?[a-z ]+?)\s+(\d+):(\d+)(?:\s*[-–]\s*(\d+))?\s*$/i.exec(query);
  if (reference) {
    const [, name, chapterNumber, start, end] = reference;
    const chapter = Object.values(chapters).find(
      (c) => c.book.toLowerCase() === name.toLowerCase() && c.number === Number(chapterNumber),
    );
    if (!chapter) {
      return {
        kind: "bad-reference",
        message: "This prototype only holds Leviticus 11, Deuteronomy 14, Mark 7, Acts 10 and Romans 14.",
      };
    }
    const from = Number(start);
    const to = Number(end ?? start);
    const numbers = chapter.verses.map((v) => v.number);
    if (to < from || !numbers.includes(from) || !numbers.includes(to)) {
      return {
        kind: "bad-reference",
        message: `${chapter.book} ${chapter.number} ends at verse ${numbers.at(-1)}. Check the verse numbers.`,
      };
    }
    return {
      kind: "results",
      mode: "reference",
      passages: [{ id: "ref", bookId: chapter.id, from, to, namesPigs: false }],
    };
  }

  if (!isSampleQuery(query)) return { kind: "no-results" };
  if (demo === "keyword") {
    return { kind: "results", mode: "keyword", passages: samplePassages.filter((p) => p.namesPigs) };
  }
  return { kind: "results", mode: "hybrid", passages: samplePassages };
}
