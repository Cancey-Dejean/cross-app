"use client";

import { searchHref, type SearchState } from "@/lib/search-url";

import type { CrossReferenceCredit as Credit } from "../../../convex/lib/related";
import type { SearchHit } from "../../../convex/lib/search/hits";
import type { SearchResponse } from "../../../convex/search";
import { CrossReferenceCredit } from "./cross-reference-credit";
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

function GroupHeading({ title, note }: { title: string; note?: string }) {
  return (
    // A heavy rule under each heading separates the groups.
    <div className="border-b-2 border-foreground px-4 pt-5 pb-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

/**
 * Search's one-hop expansion: published cross-references of the first
 * results, apart from them, each naming the result that lists it.
 */
export function LinkedList({
  hits,
  credit,
  state,
  activeKey,
}: {
  hits: SearchHit[];
  credit: Credit | null;
  state: SearchState;
  activeKey: string | null;
}) {
  if (!hits.length || !credit) return null;
  return (
    <div className="flex flex-col">
      <GroupHeading
        title="Linked by cross-reference"
        note="OpenBible.info lists these as cross-references of the first results. They may not use your words."
      />
      <ul>
        {hits.map((hit) => (
          <ResultRow
            key={hit.key}
            hit={hit}
            openHref={searchHref({ ...state, p: hit.key, read: true })}
            selected={activeKey === hit.key}
            matchLabel={hit.linkedFrom && `Cross-reference of ${hit.linkedFrom}`}
          />
        ))}
      </ul>
      <div className="px-4 py-3">
        <CrossReferenceCredit credit={credit} />
      </div>
    </div>
  );
}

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
      <GroupHeading title={group.title} note={group.note} />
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
