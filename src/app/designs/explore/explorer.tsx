"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ReaderHeader } from "../_shared/reader-header";
import { books, chapterHref, compareHref } from "../_shared/translations";
import { labelFor, referencesFrom, source, sourceKeys, textFor, type VerseKey } from "../_shared/xref";
import { Graph } from "./graph";
import { buildItems, firstCount, maxDirect, step, type Item } from "./model";

const exploreHref = (key: VerseKey) => `/designs/explore/${key}`;

export function Explorer({ verseKey }: { verseKey: VerseKey }) {
  const router = useRouter();
  const query = useSearchParams();
  const view = query.get("view");
  const [shown, setShown] = useState(firstCount);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [computed, setComputed] = useState(false);
  const [selected, setSelected] = useState(verseKey);

  const items = buildItems(verseKey, shown, expanded, computed);
  const total = referencesFrom(verseKey).length;
  const limit = Math.min(total, maxDirect);
  const active = items.find((i) => i.id === selected) ?? items[0];
  const onSelect = useCallback((id: string) => setSelected(id), []);

  // With no choice in the address: list on narrow screens, graph from 1024px.
  const graphClass = view === "graph" ? "flex" : view === "list" ? "hidden" : "hidden lg:flex";
  const listClass = view === "list" ? "block" : view === "graph" ? "hidden" : "block lg:hidden";
  const setView = (next: "graph" | "list") => router.replace(`${exploreHref(verseKey)}?view=${next}`, { scroll: false });

  const details = (item: Item) => (
    <Details
      item={item}
      items={items}
      expanded={expanded.includes(item.id)}
      onExpand={() => setExpanded((list) => [...list, item.id])}
    />
  );

  return (
    <div className="example theme-b flex flex-col">
      <ReaderHeader />
      <section aria-label="Graph controls" className="border-b border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h1 className="mr-auto text-xl font-bold">Cross-references from {items[0].label}</h1>
          <label className="flex items-center gap-2 text-sm">
            Starting verse
            <select
              value={verseKey}
              onChange={(e) => router.push(exploreHref(e.target.value))}
              className="h-11 rounded-lg border border-input bg-card px-2 text-base text-card-foreground lg:h-9 lg:text-sm"
            >
              {books.flatMap((b) =>
                sourceKeys.filter((k) => k.startsWith(`${b.id}.`)).map((k) => (
                  <option key={k} value={k}>{labelFor(k)}</option>
                )),
              )}
            </select>
          </label>
          <div role="group" aria-label="View" className="flex rounded-lg border border-input p-0.5">
            {(["graph", "list"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setView(id)}
                className={cn(
                  "min-h-10 rounded-md px-3 text-sm font-medium capitalize lg:min-h-8",
                  // Shows the effective view, including the width-based default.
                  view === id && "bg-primary text-primary-foreground",
                  !view && id === "graph" && "lg:bg-primary lg:text-primary-foreground",
                  !view && id === "list" && "max-lg:bg-primary max-lg:text-primary-foreground",
                )}
              >
                {id}
              </button>
            ))}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm lg:min-h-9">
            <input type="checkbox" className="size-5 accent-(--primary)" checked={computed} onChange={(e) => setComputed(e.target.checked)} />
            Show computed similarity (placeholder)
          </label>
        </div>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          Showing {items.length - 1} linked passages. {total} published references start at this verse
          {total > maxDirect ? `; up to ${maxDirect} can be shown here` : ""}.
        </p>
      </section>

      <main className="flex flex-1 flex-col lg:flex-row">
        <div className="min-w-0 flex-1">
          <div className={cn("flex-col", graphClass)}>
            <div className="h-[65dvh] min-h-96 w-full lg:h-[calc(100dvh-17rem)]">
              <Graph items={items} selected={active.id} onSelect={onSelect} />
            </div>
          </div>
          <div className={listClass}>
            <ul className="mx-auto max-w-2xl">
              {items.slice(1).map((item) => {
                const open = item.id === active.id;
                const parent = items.find((i) => i.id === item.from)!;
                return (
                  <li key={item.id} className="border-b border-border">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setSelected(open ? verseKey : item.id)}
                      className={cn("flex min-h-14 w-full flex-col items-start gap-0.5 border-l-4 border-transparent px-4 py-2 text-left hover:bg-card", open && "border-primary bg-card")}
                    >
                      <span className="font-semibold">{item.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.kind === "computed" ? "Computed similarity · placeholder" : `Published reference from ${parent.label}`}
                        {item.score !== null && ` · score ${item.score}`}
                      </span>
                    </button>
                    {/* The row already names the passage, so the repeated heading is visually hidden. */}
                    {open && <div className="bg-card px-5 pt-2 pb-4 [&_h2]:sr-only">{details(item)}</div>}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-3 p-4">
            {shown < limit && (
              <Button variant="outline" className="h-11 border-input bg-card lg:h-9" onClick={() => setShown((n) => Math.min(n + step, limit))}>
                Show {Math.min(step, limit - shown)} more {limit - shown === 1 ? "reference" : "references"}
              </Button>
            )}
            {(shown > firstCount || expanded.length > 0) && (
              <Button variant="ghost" className="h-11 lg:h-9" onClick={() => { setShown(firstCount); setExpanded([]); setSelected(verseKey); }}>
                Reset
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Source: <a className="underline" href={source.url}>{source.name}</a>,{" "}
              <a className="underline" href={source.licenseUrl}>{source.license}</a>. {source.changes}
            </p>
          </div>
        </div>

        {/* Beside the graph on wide screens, below it on narrow ones. The list shows details inline. */}
        <aside aria-label="Details" className={cn("border-border bg-card p-5 lg:w-96 lg:shrink-0 lg:border-l", view === "list" ? "hidden" : !view ? "hidden lg:block" : "block border-t lg:border-t-0")}>
          <div aria-live="polite">{details(active)}</div>
          <Legend />
        </aside>
      </main>
    </div>
  );
}

function Details({ item, items, expanded, onExpand }: { item: Item; items: Item[]; expanded: boolean; onExpand: () => void }) {
  if (item.kind === "computed") {
    return (
      <div className="flex flex-col gap-2 text-sm">
        <h2 className="text-lg font-bold">{item.label}</h2>
        <p>Placeholder. No similarity has been computed. A computed link means two texts are alike to a model; it is not a published cross-reference or a claim about meaning.</p>
        <p className="text-muted-foreground">Source: [embedding model and version]</p>
      </div>
    );
  }
  const text = textFor(item.key);
  const parent = items.find((i) => i.id === item.from);
  const hasMore = referencesFrom(item.key).some((r) => !items.some((i) => i.id === r.key));
  const [book, chapter, verses] = item.key.split(".");
  const [from, to] = verses.split("-").map(Number);
  const inSample = text !== null && books.some((b) => b.id === book && b.chapter === Number(chapter));
  const link = "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-8";
  return (
    <div className="flex flex-col gap-3 text-sm">
      <h2 className="text-lg font-bold">{item.label}</h2>
      {text ? (
        <p className="scripture text-base leading-7">{text} <span className="text-xs text-muted-foreground">BSB</span></p>
      ) : (
        <p className="rounded-md border border-dashed border-input p-3 text-muted-foreground">
          Verse text isn’t in this prototype’s five chapters.
        </p>
      )}
      {parent && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Link</dt>
          <dd>Published reference from {parent.label}</dd>
          <dt className="text-muted-foreground">Direction</dt>
          <dd>{parent.label} → {item.label}</dd>
          <dt className="text-muted-foreground">Source</dt>
          <dd>{source.name} ({source.id}), {source.license}</dd>
          <dt className="text-muted-foreground">Score</dt>
          <dd>{item.score ?? "None supplied"} (from the dataset; not a probability or a measure of authority)</dd>
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {inSample && <a className={link} href={chapterHref("bsb", book, from)}>Open chapter</a>}
        {inSample && <a className={link} href={compareHref(book, from, to || from)}>Compare</a>}
        {parent && sourceKeys.includes(item.key.split("-")[0]) && <a className={link} href={exploreHref(item.key.split("-")[0])}>Start graph here</a>}
        {parent?.from === null && hasMore && !expanded && (
          <button type="button" className={link} onClick={onExpand}>Show its references</button>
        )}
      </div>
    </div>
  );
}

/** Line styles in words, so the difference never depends on color. */
function Legend() {
  return (
    <ul className="mt-6 flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
      <li className="flex items-center gap-3"><span aria-hidden className="w-10 border-t-2 border-foreground" />Solid line: published cross-reference</li>
      <li className="flex items-center gap-3"><span aria-hidden className="w-10 border-t-2 border-dashed border-foreground" />Dashed line: computed similarity</li>
    </ul>
  );
}
