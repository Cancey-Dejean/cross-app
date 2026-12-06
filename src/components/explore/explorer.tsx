"use client";

import { useQuery } from "convex/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";

import { Button } from "@/components/ui/button";
import { ConvexClientProvider } from "@/components/search/convex-client";
import { CrossReferenceCredit } from "@/components/search/cross-reference-credit";
import { useWide } from "@/components/search/use-wide";
import { cn } from "@/lib/utils";

import { api } from "../../../convex/_generated/api";
import { GRAPH } from "../../../convex/lib/explore";
import { Details, Legend } from "./details";
import { Graph } from "./graph";
import { itemsOf, type Item } from "./model";

type View = "graph" | "list";

/**
 * Where keyboard focus goes once a larger graph arrives, since the button that
 * asked for it may be gone: the first reference that wasn't shown before, or,
 * when an expansion adds none, its note.
 */
type Pending = { known: ReadonlySet<string>; parent?: string };

/** Focuses the first match once it is drawn; React Flow draws new nodes a frame or two late. */
function focusWhenDrawn(selector: string) {
  let frames = 0;
  const step = () => {
    const element = document.querySelector<HTMLElement>(selector);
    // The graph brings its own nodes into view; the browser would scroll its clipped canvas.
    if (element) element.focus({ preventScroll: Boolean(element.closest(".react-flow")) });
    else if (frames++ < 30) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const itemSelector = (id: string) => `[data-item="${CSS.escape(id)}"]`;

/** The graph explorer, drawn in the browser. */
export function Explorer({ verseKey, label }: { verseKey: string; label: string }) {
  use(browser("The cross-reference graph is drawn in the browser."));
  return (
    <ConvexClientProvider>
      <ExplorerView verseKey={verseKey} label={label} />
    </ConvexClientProvider>
  );
}

function ExplorerView({ verseKey, label }: { verseKey: string; label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  const wide = useWide();
  const asked = query.get("view");
  // With no choice in the address: the list on narrow screens, the graph from 1024px.
  const view: View = asked === "graph" || asked === "list" ? asked : wide ? "graph" : "list";
  const setView = (next: View) => router.replace(`${pathname}?view=${next}`, { scroll: false });

  const [shown, setShown] = useState<number>(GRAPH.first);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [selected, setSelected] = useState(verseKey);
  const onSelect = useCallback((id: string) => setSelected(id), []);

  // Keep the last graph on screen while a larger one loads.
  const live = useQuery(api.explore.graph, { verseKey, shown, expanded });
  const [last, setLast] = useState(live);
  if (live !== undefined && live !== last) setLast(live);
  const graph = live ?? last;

  const pending = useRef<Pending | null>(null);
  useEffect(() => {
    const want = pending.current;
    if (!want || live === undefined || live.status !== "ok") return;
    const items = itemsOf(live);
    if (want.parent) {
      const parent = items.find((item) => item.id === want.parent);
      if (!parent?.expansion) return; // Not this expansion's graph yet.
      pending.current = null;
      const added = items.find((item) => item.from === want.parent && !want.known.has(item.id));
      focusWhenDrawn(added ? itemSelector(added.id) : "[data-expansion-note]");
      return;
    }
    const added = items.find((item) => !want.known.has(item.id));
    if (!added) return;
    pending.current = null;
    focusWhenDrawn(itemSelector(added.id));
  }, [live]);

  if (graph === undefined) {
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Loading cross-references…
      </p>
    );
  }
  if (graph.status !== "ok") {
    return <p className="p-4 text-sm">Cross-references from {label} can’t be shown.</p>;
  }

  const items = itemsOf(graph);
  const limit = Math.min(graph.total, GRAPH.maxDirect);
  const active = items.find((item) => item.id === selected) ?? items[0];
  const parentOf = (item: Item) => items.find((other) => other.id === item.from);
  const canExpand = expanded.length < GRAPH.maxExpanded;
  const details = (item: Item) => (
    <Details
      item={item}
      parent={parentOf(item)}
      credit={graph.credit}
      canExpand={canExpand}
      onExpand={() => {
        pending.current = { known: new Set(items.map((each) => each.id)), parent: item.id };
        setExpanded((list) => [...list, item.id]);
      }}
    />
  );
  const linked = items.length - 1;
  const status =
    graph.total === 0
      ? `No published cross-references from ${label} are stored.`
      : `Showing ${linked} linked ${linked === 1 ? "passage" : "passages"}. ${graph.total} published ${graph.total === 1 ? "reference starts" : "references start"} at this verse${graph.total > GRAPH.maxDirect ? `; up to ${GRAPH.maxDirect} can be shown here` : ""}.`;

  if (graph.total === 0) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
        {details(items[0])}
      </main>
    );
  }

  return (
    <>
      <section aria-label="Graph controls" className="border-b border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div role="group" aria-label="View" className="flex rounded-lg border border-input p-0.5">
            {(["graph", "list"] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={cn(
                  "min-h-10 cursor-pointer rounded-md px-3 text-sm font-medium capitalize lg:min-h-8",
                  view === id && "bg-primary text-primary-foreground",
                )}
              >
                {id}
              </button>
            ))}
          </div>
        </div>
        <p role="status" aria-busy={live === undefined} className="mt-2 text-sm text-muted-foreground">
          {status}
        </p>
      </section>

      <main className="flex flex-1 flex-col lg:flex-row">
        <div className="min-w-0 flex-1">
          {view === "graph" ? (
            <div className="h-[65dvh] min-h-96 w-full lg:h-[calc(100dvh-14rem)]">
              <Graph items={items} selected={active.id} onSelect={onSelect} />
            </div>
          ) : (
            <ul aria-label={`Cross-references from ${label}`} className="mx-auto max-w-2xl">
              {items.slice(1).map((item) => {
                const open = item.id === active.id;
                return (
                  <li key={item.id} className="border-b border-border">
                    <button
                      type="button"
                      data-item={item.id}
                      aria-expanded={open}
                      onClick={() => setSelected(open ? verseKey : item.id)}
                      className={cn(
                        "flex min-h-14 w-full cursor-pointer flex-col items-start gap-0.5 border-l-4 border-transparent px-4 py-2 text-left hover:bg-card",
                        open && "border-primary bg-card",
                      )}
                    >
                      <span className="font-semibold">{item.label}</span>
                      <span className="text-xs text-muted-foreground">
                        Published reference from {parentOf(item)?.label}
                      </span>
                    </button>
                    {/* The row already names the passage, so the repeated heading is visually hidden. */}
                    {open && <div className="bg-card px-5 pt-2 pb-4 [&_h2]:sr-only">{details(item)}</div>}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              {graph.shown < limit && (
                <Button
                  variant="outline"
                  className="h-11 border-input bg-card lg:h-9"
                  onClick={() => {
                    pending.current = { known: new Set(items.map((item) => item.id)) };
                    setShown(Math.min(graph.shown + GRAPH.step, limit));
                  }}
                >
                  Show {Math.min(GRAPH.step, limit - graph.shown)} more{" "}
                  {limit - graph.shown === 1 ? "reference" : "references"}
                </Button>
              )}
              {(shown > GRAPH.first || expanded.length > 0) && (
                <Button
                  variant="ghost"
                  className="h-11 lg:h-9"
                  onClick={() => {
                    setShown(GRAPH.first);
                    setExpanded([]);
                    setSelected(verseKey);
                    // The button goes away; start again from the starting verse, or the list's first row.
                    pending.current = null;
                    focusWhenDrawn(itemSelector(view === "graph" ? verseKey : items[1].id));
                  }}
                >
                  Reset
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">In OpenBible.info’s order.</p>
            {view === "graph" && (
              <p className="text-xs text-muted-foreground">
                In the graph, arrow keys move between passages; Enter or Space shows one.
              </p>
            )}
            {graph.credit && <CrossReferenceCredit credit={graph.credit} />}
          </div>
        </div>

        {/* Beside the graph on wide screens, below it on narrow ones. The list shows details inline. */}
        {view === "graph" && (
          <aside
            aria-label="Details"
            className="border-t border-border bg-card p-5 lg:w-96 lg:shrink-0 lg:border-t-0 lg:border-l"
          >
            <div aria-live="polite">{details(active)}</div>
            <div className="mt-6 border-t border-border pt-4">
              <Legend />
            </div>
          </aside>
        )}
      </main>
    </>
  );
}
