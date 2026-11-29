"use client";

import { cn } from "@/lib/utils";
import { ChapterText } from "../_shared/chapter-text";
import { NoSample } from "../_shared/frame";
import { SearchForm } from "../_shared/search-form";
import { chapters, exampleQuestion, reference, samplePassages, versesOf, type Passage } from "../_shared/scripture";
import { isSampleQuery, resultsHref, useFlow } from "../_shared/use-flow";

const BOOKS = 66;
const OLD_TESTAMENT = 39;

export function CanonAtlas() {
  const { flow, headingRef } = useFlow();

  if (flow.view === "home") {
    return (
      <div className="example theme-c">
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-5 py-[14vh]">
          <p className="text-lg font-semibold text-primary">Cross App</p>
          <h1 ref={headingRef} tabIndex={-1} className="scripture max-w-3xl text-4xl text-balance outline-none sm:text-6xl">
            Find where Scripture speaks
          </h1>
          <SearchForm size="hero" className="max-w-3xl" />
          <a href={resultsHref(exampleQuestion)} className="self-start text-lg underline underline-offset-4">
            Try: {exampleQuestion}
          </a>
          <Atlas matches={[]} query="" />
        </main>
      </div>
    );
  }

  const { query } = flow;
  const found = isSampleQuery(query);
  const results = found ? samplePassages : [];
  const open = results.find((p) => p.id === flow.passage?.id) ?? null;

  return (
    <div className="example theme-c">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 py-6 pb-24">
        <header className="flex flex-wrap items-center gap-4">
          <a href="#" className="text-lg font-semibold text-primary">Cross App</a>
          <SearchForm key={query} initial={query} className="w-full sm:flex-1" />
        </header>
        <main className="flex flex-col gap-8">
          <h1 ref={headingRef} tabIndex={-1} className="scripture text-3xl text-balance outline-none">{query}</h1>
          {!found ? (
            <NoSample query={query} />
          ) : (
            <>
              <Atlas matches={results} query={query} openId={open?.id} />
              <p role="status" className="text-muted-foreground">
                {results.length} sample passages, in canon order
              </p>
              <ol className="flex flex-col divide-y divide-border border-y border-border">
                {results.map((passage) => {
                  const expanded = open?.id === passage.id;
                  return (
                    <li key={passage.id} className="grid gap-x-8 gap-y-3 py-6 md:grid-cols-[13rem_1fr]">
                      <div className="flex flex-col gap-1">
                        <h2 className="text-xl font-semibold text-primary">{reference(passage)}</h2>
                        <p className="text-muted-foreground">
                          {passage.namesPigs ? "Mentions pigs" : "Related, no mention of pigs"} · BSB
                        </p>
                      </div>
                      <div className="flex flex-col items-start gap-4">
                        {expanded ? (
                          <div
                            id={`context-${passage.id}`}
                            tabIndex={0}
                            role="region"
                            aria-label={`${chapters[passage.bookId].book} ${chapters[passage.bookId].number}`}
                            className="max-h-[26rem] w-full overflow-y-auto overscroll-contain rounded-lg border border-border bg-card p-5 focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            <ChapterText passage={passage} className="scripture text-lg leading-9" markClassName="bg-(--mark)" />
                          </div>
                        ) : (
                          <blockquote className="scripture line-clamp-4 text-lg leading-8">
                            {versesOf(passage).map((v) => v.text).join(" ")}
                          </blockquote>
                        )}
                        <a
                          href={resultsHref(query, expanded ? undefined : passage.id)}
                          aria-expanded={expanded}
                          role="button"
                          onKeyDown={(event) => { if (event.key === " ") { event.preventDefault(); event.currentTarget.click(); } }}
                          className="rounded-md border border-input px-3 py-1.5 font-medium hover:bg-muted"
                        >
                          {expanded ? "Close context" : "Read in context"}
                          <span className="sr-only">: {reference(passage)}</span>
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** 66 slots, one per book. Lit slots hold a match and open it. */
function Atlas({ matches, query, openId }: { matches: Passage[]; query: string; openId?: string }) {
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative h-14 rounded-md border border-border bg-card">
        <div aria-hidden className="absolute inset-0 flex">
          {Array.from({ length: BOOKS }, (_, i) => (
            <span key={i} className={cn("flex-1 border-r border-border/60 last:border-r-0", i === OLD_TESTAMENT - 1 && "border-r-2 border-primary")} />
          ))}
        </div>
        {matches.map((passage) => (
          <a
            key={passage.id}
            href={resultsHref(query, passage.id)}
            aria-label={`Open ${reference(passage)}`}
            title={reference(passage)}
            style={{ left: `${((chapters[passage.bookId].order - 1) / BOOKS) * 100}%`, width: `${100 / BOOKS}%` }}
            className={cn(
              "absolute inset-y-1 min-w-1.5 rounded-sm bg-primary hover:inset-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              openId === passage.id && "inset-y-0 bg-foreground",
            )}
          />
        ))}
      </div>
      <figcaption className="flex justify-between text-sm text-muted-foreground">
        <span>Genesis · Old Testament</span>
        <span>New Testament · Revelation</span>
      </figcaption>
    </figure>
  );
}
