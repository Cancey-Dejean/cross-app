"use client";

import { searchHref, type SearchState } from "@/lib/search-url";

import type { SearchHit } from "../../../convex/lib/search/hits";
import type { SearchResponse } from "../../../convex/search";
import { ResultRow } from "./result-row";

type Mode = Extract<SearchResponse, { kind: "results" }>["mode"];

type Group = { title: string; note?: string; hits: SearchHit[] };

/**
 * Direct passages use the searched words (found by keyword, or by keyword and
 * meaning). Related passages were found by meaning alone.
 */
function groupsOf(mode: Mode, hits: SearchHit[]): Group[] {
  if (mode === "reference") return [{ title: "Reference", hits }];
  if (mode === "keyword") return [{ title: "Keyword matches", hits }];
  const groups: Group[] = [
    {
      title: "Direct passages",
      note: "These passages use your words.",
      hits: hits.filter((hit) => hit.matchType !== "semantic"),
    },
    {
      title: "Related passages",
      note: "Found by meaning; they may use other words.",
      hits: hits.filter((hit) => hit.matchType === "semantic"),
    },
  ];
  return groups.filter((group) => group.hits.length);
}

const MATCH_LABELS: Partial<Record<Mode, string>> = {
  keyword: "Keyword match",
  reference: "Exact reference",
};

/** The shown results under their headings. */
export function ResultList({
  mode,
  hits,
  state,
  activeKey,
}: {
  mode: Mode;
  hits: SearchHit[];
  state: SearchState;
  /** The result open in the reading pane. */
  activeKey: string | null;
}) {
  return groupsOf(mode, hits).map((group) => (
    <div key={group.title} className="flex flex-col">
      {/* A heavy rule under each heading separates the groups. */}
      <div className="border-b-2 border-foreground px-4 pt-5 pb-2">
        <h2 className="text-sm font-semibold">{group.title}</h2>
        {group.note && <p className="text-xs text-muted-foreground">{group.note}</p>}
      </div>
      <ul>
        {group.hits.map((hit) => (
          <ResultRow
            key={hit.key}
            hit={hit}
            openHref={searchHref({ ...state, p: hit.key, read: true })}
            selected={activeKey === hit.key}
            matchLabel={MATCH_LABELS[mode]}
          />
        ))}
      </ul>
    </div>
  ));
}
