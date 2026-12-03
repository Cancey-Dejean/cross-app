"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { searchHref, type SearchState } from "@/lib/search-url";

import { books } from "../../../convex/lib/ingest/books";
import { goTo } from "./state-link";

const TESTAMENTS = [
  ["all", "All"],
  ["ot", "Old Testament"],
  ["nt", "New Testament"],
] as const;

/**
 * Testament chips and a book list under the search field. Choosing one clears
 * the other, and closes any open passage.
 */
export function SearchFilters({ state }: { state: SearchState }) {
  const go = (next: Partial<SearchState>) =>
    goTo(searchHref({ q: state.q, t: state.t, b: state.b, ...next }));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        aria-label="Filter by testament"
        variant="outline"
        className="flex-wrap"
        value={[state.t ?? "all"]}
        onValueChange={(value) => {
          const [chosen] = value;
          if (chosen) go({ t: chosen === "all" ? undefined : (chosen as "ot" | "nt"), b: undefined });
        }}
      >
        {TESTAMENTS.map(([id, label]) => (
          // Chosen chip is filled; 44px tall for touch, 32px on wide screens.
          <ToggleGroupItem
            key={id}
            value={id}
            className="h-11 bg-card aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:h-8"
          >
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <label className="flex items-center gap-2 text-sm">
        <span className="sr-only">Filter by book</span>
        <select
          value={state.b ?? ""}
          onChange={(event) => go({ b: event.target.value || undefined, t: undefined })}
          className="h-11 rounded-lg border border-input bg-card px-2 text-base text-card-foreground lg:h-8 lg:text-sm"
        >
          <option value="">All books</option>
          <optgroup label="Old Testament">
            {books.filter((book) => book.testament === "old").map((book) => (
              <option key={book.key} value={book.key}>{book.title}</option>
            ))}
          </optgroup>
          <optgroup label="New Testament">
            {books.filter((book) => book.testament === "new").map((book) => (
              <option key={book.key} value={book.key}>{book.title}</option>
            ))}
          </optgroup>
        </select>
      </label>
    </div>
  );
}
