"use client";

import { useSearchParams } from "next/navigation";
import { use } from "react";
import { browser } from "react-dom";

import { readSearchState } from "@/lib/search-url";

import { ConvexClientProvider } from "./convex-client";
import { SearchResults } from "./search-results";

/** The search page, drawn in the browser from the address. */
export function SearchView() {
  // Questions can be private, so the server never renders them into a page.
  use(browser("Searches run in the browser."));
  const state = readSearchState(useSearchParams());
  return (
    <ConvexClientProvider>
      <SearchResults state={state} />
    </ConvexClientProvider>
  );
}
