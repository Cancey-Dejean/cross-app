"use client";

import { useQuery } from "convex/react";

import { api } from "../../../convex/_generated/api";
import { GRAPH } from "../../../convex/lib/explore";
import { CROSS_REFERENCE_DATASET } from "../../../convex/lib/ingest/datasets";
import { compareHref, exploreHref } from "../../../convex/lib/links";
import type { CrossReferenceCredit } from "../../../convex/lib/related";
import type { Item } from "./model";

const link =
  "inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-8";

// Names start with the visible words, so voice control still finds them.

/**
 * The chosen passage: its exact text, where to read it and, for a link, where
 * the link comes from. The dataset's score is never shown (ADR 0011).
 */
export function Details({
  item,
  parent,
  credit,
  canExpand,
  onExpand,
}: {
  item: Item;
  /** The node that lists this one; `undefined` for the starting verse. */
  parent: Item | undefined;
  credit: CrossReferenceCredit | null;
  /** Fewer than `GRAPH.maxExpanded` references are expanded. */
  canExpand: boolean;
  onExpand: () => void;
}) {
  const hit = useQuery(api.explore.passage, { span: item.span });
  const direct = parent?.kind === "origin";

  let text;
  if (hit === undefined) text = <p role="status">Loading text…</p>;
  else if (hit === null) {
    text = (
      <p className="rounded-md border border-dashed border-input p-3 text-muted-foreground">
        No translation here has text for {item.label}.
      </p>
    );
  } else {
    text = (
      <p className="font-scripture text-base leading-7 break-words">
        {hit.text} <span className="font-sans text-xs text-muted-foreground">{hit.translation.shortName}</span>
      </p>
    );
  }

  let expansion = null;
  if (direct && item.expansion?.status === "too-long") {
    expansion = <p>References are added from passages of up to {item.expansion.limit} verses.</p>;
  } else if (direct && item.expansion?.status === "ok" && item.expansion.added === 0) {
    expansion = <p>{item.label} lists no cross-reference that isn’t already shown.</p>;
  } else if (direct && !item.expansion && !canExpand) {
    expansion = <p>Up to {GRAPH.maxExpanded} references can be expanded at once. Reset to start again.</p>;
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <h2 className="text-lg font-bold">{item.label}</h2>
      {text}
      {parent && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Link</dt>
          <dd>Published cross-reference from {parent.label}</dd>
          <dt className="text-muted-foreground">Direction</dt>
          <dd>
            {parent.label} → {item.label}
          </dd>
          {credit && (
            <>
              <dt className="text-muted-foreground">Source</dt>
              <dd>
                {credit.name} ({CROSS_REFERENCE_DATASET}), {credit.license}
              </dd>
            </>
          )}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-x-4">
        {hit && (
          <>
            <a className={link} href={hit.href} aria-label={`Open chapter: ${item.label}`}>
              Open chapter
            </a>
            <a
              className={link}
              href={compareHref(hit.chapter.book, hit.chapter.number, hit.marked)}
              aria-label={`Compare: ${item.label}`}
            >
              Compare
            </a>
          </>
        )}
        {parent && (
          <a className={link} href={exploreHref(item.span.start)} aria-label={`Start graph here: ${item.label}`}>
            Start graph here
          </a>
        )}
        {direct && !item.expansion && canExpand && (
          <button
            type="button"
            className={`cursor-pointer ${link}`}
            aria-label={`Show its references: ${item.label}`}
            onClick={onExpand}
          >
            Show its references
          </button>
        )}
      </div>
      {/* Focused when "Show its references" adds nothing, since that button is gone. */}
      {expansion && (
        <div data-expansion-note tabIndex={-1} className="outline-ring focus-visible:outline-2">
          {expansion}
        </div>
      )}
    </div>
  );
}

/** Line styles in words, so the difference never depends on color. */
export function Legend() {
  return (
    <ul aria-label="Line styles" className="flex flex-col gap-2 text-xs text-muted-foreground">
      <li className="flex items-center gap-3">
        <span aria-hidden className="w-10 border-t-2 border-foreground" />
        Solid line: published cross-reference
      </li>
      <li className="flex items-center gap-3">
        <span aria-hidden className="w-10 border-t-2 border-dashed border-foreground" />
        Dashed line: computed similarity (none is shown yet)
      </li>
    </ul>
  );
}
