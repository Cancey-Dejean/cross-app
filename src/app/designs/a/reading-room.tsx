"use client";

import { ArrowLeft, Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChapterText } from "../_shared/chapter-text";
import { NoSample } from "../_shared/frame";
import { SearchForm } from "../_shared/search-form";
import { chapters, exampleQuestion, reference, samplePassages, versesOf, type Passage } from "../_shared/scripture";
import { isSampleQuery, readHref, resultsHref, useFlow } from "../_shared/use-flow";

const more = ["swine"];

export function ReadingRoom() {
  const { flow, headingRef } = useFlow();

  return (
    <div className="example theme-a">
      <header className="mx-auto flex w-full max-w-4xl items-baseline justify-between gap-4 px-5 py-5">
        <a href="#" className="scripture text-xl italic">Cross App</a>
        <span className="text-sm text-muted-foreground">Berean Standard Bible</span>
      </header>

      {flow.view === "home" && (
        <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 pt-[12vh] pb-24">
          <h1 ref={headingRef} tabIndex={-1} className="scripture text-center text-4xl text-balance outline-none sm:text-5xl">
            Search the Scriptures
          </h1>
          <SearchForm size="hero" />
          <div className="flex flex-col gap-3">
            <h2 className="text-sm text-muted-foreground">Try a question</h2>
            <ul className="flex flex-col divide-y divide-border border-y border-border">
              {[exampleQuestion, ...more].map((question) => (
                <li key={question}>
                  <a href={resultsHref(question)} className="scripture block py-3 text-lg hover:text-primary">
                    {question}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-muted-foreground">
            Results are passages of Scripture, shown as written. No generated answers.
          </p>
        </main>
      )}

      {flow.view === "results" && (
        <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-5 pb-24">
          <SearchForm key={flow.query} initial={flow.query} />
          <h1 ref={headingRef} tabIndex={-1} className="scripture text-2xl text-balance outline-none">
            {flow.query}
          </h1>
          {isSampleQuery(flow.query) ? (
            <>
              <p role="status" className="-mt-6 text-sm text-muted-foreground">
                {samplePassages.length} sample passages
              </p>
              <Group title="Passages that mention pigs" query={flow.query} items={samplePassages.filter((p) => p.namesPigs)} />
              <Group title="Related passages that do not mention pigs" query={flow.query} items={samplePassages.filter((p) => !p.namesPigs)} />
            </>
          ) : (
            <NoSample query={flow.query} />
          )}
        </main>
      )}

      {flow.view === "read" && (
        <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-5 pb-32">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" nativeButton={false} render={<a href={resultsHref(flow.query)} />}>
              <ArrowLeft data-icon="inline-start" aria-hidden />
              Back to results
            </Button>
            <CopyLink key={flow.passage.id} />
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="scripture text-center text-4xl outline-none">
            {chapters[flow.passage.bookId].book} {chapters[flow.passage.bookId].number}
          </h1>
          <ChapterText headingAs="h2" passage={flow.passage} className="scripture text-xl leading-9" markClassName="bg-(--mark)" />
        </main>
      )}
    </div>
  );
}

function Group({ title, items, query }: { title: string; items: Passage[]; query: string }) {
  return (
    <section className="flex flex-col">
      <h2 className="border-b-2 border-foreground pb-2 text-sm font-semibold">{title}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((passage) => (
          <li key={passage.id} className="grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[10rem_1fr]">
            <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-1 sm:text-right">
              <h3 className="font-semibold text-primary">{reference(passage)}</h3>
              <span className="text-xs text-muted-foreground">BSB</span>
            </div>
            <div className="flex flex-col items-start gap-3">
              <blockquote className="scripture text-xl leading-8 text-pretty">
                {versesOf(passage).map((verse) => (
                  <span key={verse.number}>
                    <sup className="mr-1 text-[0.65em] text-muted-foreground">{verse.number}</sup>
                    {verse.text}{" "}
                  </span>
                ))}
              </blockquote>
              <a href={readHref(query, passage.id)} className="text-sm font-medium text-primary underline underline-offset-4">
                Read in context<span className="sr-only">: {reference(passage)}</span>
              </a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CopyLink() {
  const [status, setStatus] = useState("Copy link");
  return (
    <Button
      variant="outline"
      onClick={() =>
        navigator.clipboard.writeText(window.location.href).then(
          () => setStatus("Link copied"),
          () => setStatus("Copy failed"),
        )
      }
    >
      <Link2 data-icon="inline-start" aria-hidden />
      <span aria-live="polite">{status}</span>
    </Button>
  );
}
