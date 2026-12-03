/**
 * The search page's state lives in its address, so a search can be shared,
 * reloaded and walked with Back and Forward:
 * `q` query · `t` testament (`ot`, `nt`) · `b` book code · `p` open result ·
 * `read` reading panel open on narrow screens · `all` every result shown.
 */
import type { SearchFilters } from "../../convex/lib/search/filters";

export type SearchState = {
  q: string;
  t?: "ot" | "nt";
  b?: string;
  p?: string;
  read?: boolean;
  all?: boolean;
};

export function readSearchState(params: URLSearchParams): SearchState {
  const t = params.get("t");
  return {
    q: params.get("q") ?? "",
    t: t === "ot" || t === "nt" ? t : undefined,
    b: params.get("b") || undefined,
    p: params.get("p") || undefined,
    read: params.get("read") === "1",
    all: params.get("all") === "1",
  };
}

export function searchHref(state: Partial<SearchState>) {
  const params = new URLSearchParams();
  if (state.q) params.set("q", state.q);
  if (state.t) params.set("t", state.t);
  if (state.b) params.set("b", state.b);
  if (state.p) params.set("p", state.p);
  if (state.read) params.set("read", "1");
  if (state.all) params.set("all", "1");
  return `/search?${params}`;
}

/** What the search service filters on. */
export function filtersOf(state: SearchState): SearchFilters {
  return {
    testament: state.t === "ot" ? "old" : state.t === "nt" ? "new" : undefined,
    bookKey: state.b,
  };
}
