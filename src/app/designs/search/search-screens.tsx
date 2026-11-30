"use client";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { ChapterText } from "../_shared/chapter-text";
import { fontVariables } from "../_shared/fonts";
import { chapterHref } from "../_shared/translations";
import { chapters, exampleQuestion, reference, samplePassages, versesOf } from "../_shared/scripture";
import { ResultRow } from "./result-row";
import { SearchField } from "./search-field";
import { href, outcomeFor, useParams, useWide, type Params } from "./state";
import { KeywordOnlyBanner, LoadingPane, LoadingRows, OutcomeNotice } from "./states";

const examples = [exampleQuestion, "swine", "Acts 10:9-16"];
const firstPage = 4;

export function SearchScreens() {
  const params = useParams();
  return (
    <div className="example theme-b flex flex-col">
      <ReviewControls params={params} />
      {params.q ? <Results params={params} query={params.q} /> : <Landing params={params} />}
    </div>
  );
}

function Landing({ params }: { params: Params }) {
  const quote = samplePassages[1];
  return (
    <main className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:py-[10vh]">
      <div className="flex min-w-0 flex-col gap-6">
        <p className="font-bold">Cross App</p>
        <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-6xl">
          Ask a question. Read the passage.
        </h1>
        <SearchField key="landing" params={params} size="hero" />
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold text-muted-foreground">Try one</h2>
          <ul className="flex flex-col">
            {examples.map((example) => (
              <li key={example}>
                <a href={href({ q: example, demo: params.demo })} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 lg:min-h-8">
                  {example}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="max-w-prose text-sm text-muted-foreground">
          Results are passages of Scripture, shown as written. No generated answers. Questions and topics
          are sent to OpenAI to find passages by meaning.
        </p>
      </div>
      <figure className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <blockquote className="scripture text-xl leading-9 sm:text-2xl sm:leading-10">
          <mark className="box-decoration-clone bg-(--mark) text-inherit">
            {versesOf(quote).map((v) => v.text).join(" ")}
          </mark>
        </blockquote>
        <figcaption className="text-sm text-muted-foreground">
          {reference(quote)} · Berean Standard Bible
        </figcaption>
      </figure>
    </main>
  );
}

function Results({ params, query }: { params: Params; query: string }) {
  const wide = useWide();
  const outcome = outcomeFor(query, params.demo);
  const all = outcome.kind === "results" ? outcome.passages : [];
  const mode = outcome.kind === "results" ? outcome.mode : null;

  const books = [...new Set(all.map((p) => p.bookId))];
  const filtered = all.filter((p) => {
    const testament = chapters[p.bookId].order <= 39 ? "ot" : "nt";
    return (!params.t || params.t === testament) && (!params.b || params.b === p.bookId);
  });
  const visible = params.all ? filtered : filtered.slice(0, firstPage);
  const hidden = filtered.length - visible.length;

  const chosen = visible.find((p) => p.id === params.p) ?? null;
  // The wide pane always shows something. A narrow screen waits for a choice.
  const active = chosen ?? (wide ? (visible[0] ?? null) : null);
  const closeReader = href({ ...params, read: undefined });

  const status =
    outcome.kind === "loading"
      ? "Searching…"
      : outcome.kind !== "results"
        ? ""
        : filtered.length === 0
          ? "No passages match these filters"
          : `${filtered.length} ${filtered.length === 1 ? "passage" : "passages"}${mode === "reference" ? ", exact reference" : mode === "keyword" ? ", keyword only" : ""}`;

  const groups =
    mode === "hybrid"
      ? [
          { title: "Direct passages", note: "In this sample: the text names pigs.", items: visible.filter((p) => p.namesPigs) },
          { title: "Related passages", note: "In this sample: the text does not name pigs.", items: visible.filter((p) => !p.namesPigs) },
        ].filter((group) => group.items.length)
      : [{ title: mode === "reference" ? "Reference" : "Keyword matches", note: "", items: visible }];

  return (
    <>
      <header className="flex flex-col gap-2 border-b border-border bg-card px-4 py-3 sm:flex-row sm:items-start sm:gap-4">
        <a href={href({ demo: params.demo })} className="font-bold sm:pt-3">Cross App</a>
        <SearchField key={query} params={params} className="w-full max-w-2xl sm:flex-1" />
      </header>
      <main className="grid flex-1 lg:grid-cols-[minmax(22rem,2fr)_3fr]">
        <section aria-label="Search results" aria-busy={outcome.kind === "loading"} className="flex min-w-0 flex-col border-border lg:h-[calc(100dvh-9rem)] lg:overflow-y-auto lg:border-r">
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <h1 className="text-lg font-semibold text-balance break-words">{query}</h1>
            {all.length > 0 && mode !== "reference" && <Filters params={params} books={books} />}
            <p role="status" className="text-sm text-muted-foreground empty:hidden">{status}</p>
          </div>

          {mode === "keyword" && <KeywordOnlyBanner params={params} />}
          {outcome.kind === "loading" && <LoadingRows />}
          <OutcomeNotice outcome={outcome} params={params} />

          {outcome.kind === "results" && filtered.length === 0 && (
            <div className="m-4 flex flex-col items-start gap-3 rounded-lg border border-dashed border-input p-5">
              <h2 className="font-semibold">Nothing in this part of the Bible</h2>
              <a className="text-sm font-medium underline underline-offset-4" href={href({ ...params, t: undefined, b: undefined, p: undefined })}>
                Clear filters
              </a>
            </div>
          )}

          {visible.length > 0 &&
            groups.map((group) => (
              <div key={group.title} className="flex flex-col">
                <div className="border-b-2 border-foreground px-4 pt-5 pb-2">
                  <h2 className="text-sm font-semibold">{group.title}</h2>
                  {group.note && <p className="text-xs text-muted-foreground">{group.note}</p>}
                </div>
                <ul>
                  {group.items.map((passage) => (
                    <ResultRow
                      key={passage.id}
                      passage={passage}
                      params={params}
                      selected={active?.id === passage.id}
                      matchLabel={mode === "keyword" ? "Keyword match" : mode === "reference" ? "Exact reference" : undefined}
                    />
                  ))}
                </ul>
              </div>
            ))}

          {hidden > 0 && (
            <div className="p-4">
              <Button variant="outline" className="h-11 w-full border-input bg-card lg:h-9" onClick={() => { window.location.hash = href({ ...params, all: "1" }); }}>
                Show {hidden} more {hidden === 1 ? "passage" : "passages"}
              </Button>
            </div>
          )}
          {visible.length > 0 && (
            <p className="p-4 text-xs text-muted-foreground">Scripture: Berean Standard Bible (public domain).</p>
          )}
        </section>

        {wide && (
          <article aria-label="Reading pane" className="h-[calc(100dvh-9rem)] overflow-y-auto bg-card px-10 pb-10">
            {outcome.kind === "loading" ? (
              <div className="pt-10"><LoadingPane /></div>
            ) : active ? (
              <div className="mx-auto flex max-w-2xl flex-col gap-6">
                {/* Stays pinned, so the highlighted range is always named. */}
                <header className="sticky top-0 z-10 flex flex-col gap-1 border-b border-border bg-card pt-8 pb-3">
                  <h2 className="text-2xl font-bold">{chapters[active.bookId].book} {chapters[active.bookId].number}</h2>
                  <p className="text-sm text-muted-foreground">
                    Berean Standard Bible · highlighted: {reference(active)} ·{" "}
                    <a href={chapterHref("bsb", active.bookId, active.from)} className="font-medium text-primary underline underline-offset-4">Open chapter</a>
                  </p>
                </header>
                <ChapterText key={active.id} passage={active} className="scripture text-lg leading-9" markClassName="bg-(--mark)" />
              </div>
            ) : (
              <p className="pt-20 text-center text-sm text-muted-foreground">A passage opens here when there is a result.</p>
            )}
          </article>
        )}
      </main>

      {!wide && (
        <Sheet open={chosen !== null && params.read === "1"} onOpenChange={(open) => { if (!open) window.location.replace(closeReader); }}>
          <SheetContent side="bottom" className={cn(fontVariables, "theme-b max-h-[85dvh] overscroll-contain font-(family-name:--font-ui)")}>
            {chosen && (
              <>
                <SheetHeader>
                  <SheetTitle>{chapters[chosen.bookId].book} {chapters[chosen.bookId].number}</SheetTitle>
                  <SheetDescription>Berean Standard Bible · highlighted: {reference(chosen)}</SheetDescription>
                </SheetHeader>
                <a href={chapterHref("bsb", chosen.bookId, chosen.from)} className="inline-flex min-h-11 items-center self-start px-4 text-sm font-medium text-primary underline underline-offset-4">Open chapter</a>
                {/* Focusable so keyboard users can scroll the chapter. */}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Chapter text"
                  className="overflow-y-auto px-5 pb-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <ChapterText passage={chosen} className="scripture text-lg leading-9" markClassName="bg-(--mark)" />
                </div>
              </>
            )}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

function Filters({ params, books }: { params: Params; books: string[] }) {
  const go = (next: Params) => {
    window.location.hash = href({ ...params, ...next, p: undefined, all: undefined });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        aria-label="Filter by testament"
        variant="outline"
        className="flex-wrap"
        value={[params.t ?? "all"]}
        onValueChange={(value) => value[0] && go({ t: value[0] === "all" ? undefined : value[0], b: undefined })}
      >
        {[["all", "All"], ["ot", "Old Testament"], ["nt", "New Testament"]].map(([id, label]) => (
          <ToggleGroupItem key={id} value={id} className="h-11 bg-card aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:h-8">
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <label className="flex items-center gap-2 text-sm">
        <span className="sr-only">Filter by book</span>
        <select
          value={params.b ?? ""}
          onChange={(event) => go({ b: event.target.value || undefined, t: undefined })}
          className="h-11 rounded-lg border border-input bg-card px-2 text-base text-card-foreground lg:h-8 lg:text-sm"
        >
          <option value="">All books</option>
          {books.map((id) => (
            <option key={id} value={id}>{chapters[id].book}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Review tool, not part of the design. */
function ReviewControls({ params }: { params: Params }) {
  const set = (next: Params) => {
    window.location.hash = href({ ...params, ...next });
  };
  const select = "rounded border border-neutral-600 bg-neutral-900 px-1.5 py-1 text-neutral-100";
  return (
    <div data-review className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-800 bg-neutral-950 px-4 py-2 font-sans text-xs text-neutral-300">
      <label className="flex items-center gap-1.5">
        Show state
        <select
          className={select}
          value={params.demo ?? ""}
          onChange={(event) =>
            set({ demo: event.target.value || undefined, q: params.q ?? (event.target.value ? exampleQuestion : undefined) })
          }
        >
          <option value="">From the query</option>
          <option value="loading">Loading</option>
          <option value="keyword">Keyword only (degraded)</option>
          <option value="error">Search failed</option>
          <option value="limited">Rate limited</option>
        </select>
      </label>
    </div>
  );
}
