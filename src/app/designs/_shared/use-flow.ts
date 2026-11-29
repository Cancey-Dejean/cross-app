"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { samplePassages, type Passage } from "./scripture";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export type Flow =
  | { view: "home" }
  | { view: "results"; query: string; passage: Passage | null }
  | { view: "read"; query: string; passage: Passage };

/**
 * Prototype navigation kept in the URL hash, so refresh and Back work.
 * #results?q=…  ·  #results?q=…&p=lev  ·  #read?q=…&p=lev
 */
export function useFlow() {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  const [view, search] = hash.slice(1).split("?");
  const params = new URLSearchParams(search);
  const query = params.get("q") ?? "";
  const passage = samplePassages.find((p) => p.id === params.get("p")) ?? null;

  let flow: Flow = { view: "home" };
  if (view === "read" && passage) flow = { view: "read", query, passage };
  else if (view === "results") flow = { view: "results", query, passage };

  /** Move focus to the new view's heading after the screen changes. */
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previous = useRef(flow.view);
  useEffect(() => {
    if (previous.current === flow.view) return;
    previous.current = flow.view;
    // The reader scrolls to the matched verse itself.
    if (flow.view !== "read") window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [flow.view]);

  return { flow, headingRef };
}

export function resultsHref(query: string, passageId?: string) {
  const params = new URLSearchParams({ q: query });
  if (passageId) params.set("p", passageId);
  return `#results?${params}`;
}

export function readHref(query: string, passageId: string) {
  return `#read?${new URLSearchParams({ q: query, p: passageId })}`;
}

export function isSampleQuery(query: string) {
  return /\b(pork|pig|pigs|swine)\b/i.test(query);
}
