"use client";

import type { SearchHit } from "../../../convex/lib/search/hits";
import { LoadingPane } from "./loading";
import { MarkedChapter } from "./marked-chapter";

/** What the pane names: the translation, the marked verses, and the reader link. */
export function ReadingSource({ hit }: { hit: SearchHit }) {
  return (
    <>
      {hit.translation.name} · highlighted: {hit.label} ·{" "}
      <a href={hit.href} className="font-medium text-primary underline underline-offset-4">
        Open chapter
      </a>
    </>
  );
}

/** Wide screens: the open result's chapter beside the results. */
export function ReadingPane({ hit, loading }: { hit: SearchHit | null; loading: boolean }) {
  return (
    <article
      aria-label="Reading pane"
      className="h-[calc(100dvh-4.5rem)] overflow-y-auto bg-card px-10 pb-10"
    >
      {loading ? (
        <div className="pt-10">
          <LoadingPane />
        </div>
      ) : hit ? (
        <div className="mx-auto flex max-w-2xl flex-col gap-6">
          {/* Stays pinned, so the highlighted range is always named. */}
          <header className="sticky top-0 z-10 flex flex-col gap-1 border-b border-border bg-card pt-8 pb-3">
            <h2 className="text-2xl font-bold">
              {hit.chapter.title} {hit.chapter.number}
            </h2>
            <p className="text-sm text-muted-foreground">
              <ReadingSource hit={hit} />
            </p>
          </header>
          <MarkedChapter key={hit.key} hit={hit} />
        </div>
      ) : (
        <p className="pt-20 text-center text-sm text-muted-foreground">
          A passage opens here when there is a result.
        </p>
      )}
    </article>
  );
}
