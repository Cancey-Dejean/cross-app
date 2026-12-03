import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { LoadingRows } from "@/components/search/loading";
import { SearchView } from "@/components/search/search-view";

export const metadata: Metadata = {
  title: "Search · Cross App",
  // Queries can be private: keep result pages out of search engines.
  robots: { index: false, follow: true },
};

/** Shown until the browser has read the address and started the search. */
function SearchFallback() {
  return (
    <>
      <header className="border-b border-border bg-card px-4 py-3">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
      </header>
      <p role="status" className="p-4 text-sm text-muted-foreground">
        Searching…
      </p>
      <LoadingRows />
    </>
  );
}

export default function SearchPage() {
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={<SearchFallback />}>
        <SearchView />
      </Suspense>
    </div>
  );
}
