"use client";

import { useState, useSyncExternalStore } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { ChapterText } from "../_shared/chapter-text";
import { fontVariables } from "../_shared/fonts";
import { NoSample } from "../_shared/frame";
import { SearchForm } from "../_shared/search-form";
import { chapters, exampleQuestion, reference, samplePassages, versesOf, type Passage } from "../_shared/scripture";
import { isSampleQuery, resultsHref, useFlow } from "../_shared/use-flow";

const wideQuery = "(min-width: 64rem)";

function useWide() {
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

const filters = [
  { id: "all", label: "All" },
  { id: "ot", label: "Old Testament" },
  { id: "nt", label: "New Testament" },
];

export function StudyDesk() {
  const { flow, headingRef } = useFlow();
  const wide = useWide();
  const [testament, setTestament] = useState("all");

  if (flow.view === "home") {
    return (
      <div className="example theme-b">
        <main className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-[10vh] lg:grid-cols-[1.1fr_1fr]">
          <div className="flex flex-col gap-6">
            <p className="font-bold">Cross App</p>
            <h1 ref={headingRef} tabIndex={-1} className="text-4xl font-bold tracking-tight text-balance outline-none sm:text-6xl">
              Ask a question. Read the passage.
            </h1>
            <SearchForm size="hero" />
            <a href={resultsHref(exampleQuestion)} className="self-start text-sm underline underline-offset-4">
              Example: {exampleQuestion}
            </a>
          </div>
          <figure className="flex flex-col gap-3 rounded-xl border border-border bg-card p-8 shadow-sm">
            <blockquote className="scripture text-2xl leading-10">
              <mark className="box-decoration-clone bg-(--mark) text-inherit">
                {versesOf(samplePassages[1]).map((v) => v.text).join(" ")}
              </mark>
            </blockquote>
            <figcaption className="text-sm text-muted-foreground">
              {reference(samplePassages[1])} · Berean Standard Bible
            </figcaption>
          </figure>
        </main>
      </div>
    );
  }

  const { query } = flow;
  const found = isSampleQuery(query);
  const results = found
    ? samplePassages.filter((p) => testament === "all" || (chapters[p.bookId].order < 40) === (testament === "ot"))
    : [];
  // A wide screen always shows a passage; a phone only after one is chosen.
  const chosen = results.find((p) => p.id === flow.passage?.id) ?? null;
  const active = chosen ?? (wide ? (results[0] ?? null) : null);

  return (
    <div className="example theme-b flex flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-border bg-card px-4 py-3">
        <a href="#" className="font-bold">Cross App</a>
        <SearchForm key={query} initial={query} className="w-full max-w-2xl sm:flex-1" />
      </header>
      <main className="grid flex-1 lg:grid-cols-[minmax(22rem,2fr)_3fr]">
        <section className="flex flex-col border-border lg:h-[calc(100vh-6.5rem)] lg:overflow-y-auto lg:border-r">
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <h1 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-balance outline-none">
              {query}
            </h1>
            {found && (
              <ToggleGroup
                aria-label="Filter by testament"
                variant="outline"
                size="sm"
                className="flex-wrap"
                value={[testament]}
                onValueChange={(value) => value[0] && setTestament(value[0])}
              >
                {filters.map((f) => (
                  <ToggleGroupItem key={f.id} value={f.id} className="bg-card aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                    {f.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
            {found && <p role="status" className="text-sm text-muted-foreground">{results.length} sample passages</p>}
          </div>
          {!found && <div className="p-4"><NoSample query={query} /></div>}
          <ul className="flex flex-col">
            {results.map((passage) => (
              <li key={passage.id} className="border-b border-border">
                <a
                  href={resultsHref(query, passage.id)}
                  aria-current={active?.id === passage.id ? "true" : undefined}
                  className={cn(
                    "flex flex-col gap-1.5 border-l-4 border-transparent p-4 hover:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    active?.id === passage.id && "border-primary bg-card",
                  )}
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold">{reference(passage)}</span>
                    <span className="text-xs text-muted-foreground">
                      {passage.namesPigs ? "Mentions pigs" : "Related · no mention of pigs"} · BSB
                    </span>
                  </span>
                  <span className="scripture line-clamp-3 text-base leading-7">
                    {versesOf(passage).map((v) => v.text).join(" ")}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {wide && active && (
          <article aria-label="Reading pane" className="h-[calc(100vh-6.5rem)] overflow-y-auto bg-card px-10 py-10">
            <div className="mx-auto flex max-w-2xl flex-col gap-6">
              <PaneTitle passage={active} />
              <ChapterText passage={active} className="scripture text-lg leading-9" markClassName="bg-(--mark)" />
            </div>
          </article>
        )}
      </main>

      {!wide && (
        <Sheet open={chosen !== null} onOpenChange={(open) => { if (!open) window.location.hash = resultsHref(query); }}>
          <SheetContent side="bottom" className={cn(fontVariables, "theme-b max-h-[85dvh] overscroll-contain font-(family-name:--font-ui)")}>
            {chosen && (
              <>
                <SheetHeader>
                  <SheetTitle>{reference(chosen)}</SheetTitle>
                  <SheetDescription>Full chapter · Berean Standard Bible</SheetDescription>
                </SheetHeader>
                <div className="overflow-y-auto px-5 pb-10">
                  <ChapterText passage={chosen} className="scripture text-lg leading-9" markClassName="bg-(--mark)" />
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

function PaneTitle({ passage }: { passage: Passage }) {
  const chapter = chapters[passage.bookId];
  return (
    <header className="flex flex-col gap-1 border-b border-border pb-4">
      <h2 className="text-2xl font-bold">{chapter.book} {chapter.number}</h2>
      <p className="text-sm text-muted-foreground">Berean Standard Bible · highlighted: {reference(passage)}</p>
    </header>
  );
}
