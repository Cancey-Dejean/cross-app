"use client";

import Link from "next/link";
import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { filtersOf, searchHref, type SearchState } from "@/lib/search-url";

import type { SearchHit } from "../../../convex/lib/search/hits";
import { LoadingRows } from "./loading";
import { ReadingPane } from "./reading-pane";
import { ReadingPanel } from "./reading-panel";
import { LinkedList, ResultList } from "./result-list";
import { SearchField } from "./search-field";
import { SearchFilters } from "./search-filters";
import {
  EmptyQuery,
  FilteredToNothing,
  KeywordOnlyNotice,
  NoResults,
  QueryRefused,
  ReferenceNotFound,
  SearchFailed,
} from "./search-notices";
import { goTo } from "./state-link";
import { type SearchStatus, useSearch } from "./use-search";
import { useWide } from "./use-wide";

/** Results shown before “Show more”. */
const FIRST_PAGE = 10;

/** What the status line announces to screen readers and shows to everyone. */
function statusText(search: SearchStatus, shown: number) {
  if (search.status === "loading") return "Searching…";
  if (search.status !== "done" || search.response.kind !== "results") return "";
  const { mode } = search.response;
  if (shown === 0) return "No passages found";
  const count = `${shown} ${shown === 1 ? "passage" : "passages"}`;
  if (mode === "reference") return `${count}, exact reference`;
  if (mode === "keyword") return `${count}, keyword only`;
  return count;
}

/** The search page under its header: results, notices and the reading pane. */
export function SearchResults({ state }: { state: SearchState }) {
  const wide = useWide();
  const filters = filtersOf(state);
  const { state: search, retry: searchAgain } = useSearch(state.q, filters.testament, filters.bookKey);
  // "Try again" disappears while the search runs: focus goes to the question,
  // and the status line below it says what came back.
  const heading = useRef<HTMLHeadingElement>(null);
  const retry = () => {
    heading.current?.focus();
    searchAgain();
  };

  const response = search.status === "done" ? search.response : null;
  const results: SearchHit[] = response?.kind === "results" ? response.results : [];
  const mode = response?.kind === "results" ? response.mode : null;
  const filtered = Boolean(state.t || state.b);
  const isReference = mode === "reference" || response?.kind === "reference-not-found";

  const linked: SearchHit[] = response?.kind === "results" ? response.linked : [];
  const linkedCredit = response?.kind === "results" ? response.linkedCredit : null;

  const visible = state.all ? results : results.slice(0, FIRST_PAGE);
  const hidden = results.length - visible.length;
  const chosen = [...visible, ...linked].find((hit) => hit.key === state.p) ?? null;
  // The wide pane always shows something. A narrow screen waits for a choice.
  const active = chosen ?? (wide ? (visible[0] ?? null) : null);

  return (
    <>
      <header className="flex flex-col gap-2 border-b border-border bg-card px-4 py-3 sm:flex-row sm:items-start sm:gap-4">
        <Link href="/" className="font-bold sm:pt-3">
          Cross App
        </Link>
        <SearchField key={state.q} initialQuery={state.q} className="w-full max-w-2xl sm:flex-1" />
      </header>
      <main className="grid flex-1 lg:grid-cols-[minmax(22rem,2fr)_3fr]">
        <section
          aria-label="Search results"
          aria-busy={search.status === "loading"}
          className="flex min-w-0 flex-col border-border lg:h-[calc(100dvh-4.5rem)] lg:overflow-y-auto lg:border-r"
        >
          <div className="flex flex-col gap-3 border-b border-border p-4">
            <h1
              ref={heading}
              tabIndex={-1}
              className="text-lg font-semibold text-balance break-words outline-none"
            >
              {state.q || "Search"}
            </h1>
            {state.q && !isReference && <SearchFilters state={state} />}
            <p role="status" className="text-sm text-muted-foreground empty:hidden">
              {statusText(search, results.length)}
            </p>
          </div>

          {!state.q && <EmptyQuery />}
          {state.q && search.status === "loading" && <LoadingRows />}
          {search.status === "failed" && <SearchFailed onRetry={retry} />}
          {search.status === "limited" && (
            <SearchFailed retryAfterSeconds={search.retryAfterSeconds} onRetry={retry} />
          )}
          {response?.kind === "invalid-query" && <QueryRefused message={response.message} />}
          {response?.kind === "reference-not-found" && (
            <ReferenceNotFound message={response.message} />
          )}
          {mode === "keyword" && <KeywordOnlyNotice onRetry={retry} />}
          {mode && results.length === 0 &&
            (filtered ? (
              <FilteredToNothing clearHref={searchHref({ q: state.q })} />
            ) : (
              <NoResults />
            ))}

          {mode && visible.length > 0 && (
            <ResultList mode={mode} hits={visible} state={state} activeKey={active?.key ?? null} />
          )}
          {hidden > 0 && (
            <div className="p-4">
              <Button
                variant="outline"
                className="h-11 w-full border-input bg-card lg:h-9"
                onClick={() => goTo(searchHref({ ...state, all: true }))}
              >
                Show {hidden} more {hidden === 1 ? "passage" : "passages"}
              </Button>
            </div>
          )}
          {mode && visible.length > 0 && (
            <LinkedList
              hits={linked}
              credit={linkedCredit}
              state={state}
              activeKey={active?.key ?? null}
            />
          )}
        </section>

        {wide && <ReadingPane hit={active} loading={search.status === "loading"} />}
      </main>

      {!wide && (
        <ReadingPanel
          hit={state.read ? chosen : null}
          onClose={() => goTo(searchHref({ ...state, read: false }), "replace")}
        />
      )}
    </>
  );
}
