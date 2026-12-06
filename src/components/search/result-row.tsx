"use client";

import { cva } from "class-variance-authority";
import { useId, useState } from "react";

import { compareHref } from "../../../convex/lib/links";
import { mayShowCrossReferences } from "../../../convex/lib/ingest/datasets";
import type { SearchHit } from "../../../convex/lib/search/hits";
import { CrossReferences, CrossReferencesToggle } from "./cross-references";
import { StateLink } from "./state-link";

// The open result gets a bar on its left and the card background.
const rowVariants = cva(
  "relative flex flex-col gap-1.5 border-b border-l-4 border-b-border border-l-transparent px-4 pt-4 pb-2 hover:bg-card",
  { variants: { selected: { true: "border-l-primary bg-card" } } },
);

// Row actions: 44px tall for touch, 32px on wide screens.
const action =
  "relative z-10 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-8";

/** One passage: its reference, translation, first lines and actions. */
export function ResultRow({
  hit,
  openHref,
  selected,
  matchLabel,
}: {
  hit: SearchHit;
  /** Opens this passage in the reading pane or panel. */
  openHref: string;
  selected: boolean;
  /** How it matched, in words, never by color alone. */
  matchLabel?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  // One hop only: a cross-reference's own references are not offered here.
  const canList = mayShowCrossReferences() && hit.matchType !== "crossReference";
  return (
    <li className={rowVariants({ selected })}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-semibold">
          {/* The ::after stretches this link over the whole row. */}
          <StateLink
            href={openHref}
            aria-current={selected ? "true" : undefined}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >
            {hit.label}
          </StateLink>
        </h3>
        <span className="text-xs text-muted-foreground">
          {matchLabel && `${matchLabel} · `}
          {hit.translation.shortName}
        </span>
      </div>
      <p className="line-clamp-3 font-scripture text-base leading-7 break-words">{hit.text}</p>
      <div className="-ml-2 flex flex-wrap gap-x-1">
        {/* Names start with the visible words, so voice control still finds them. */}
        <StateLink href={openHref} aria-label={`Read in context: ${hit.label}`} className={action}>
          Read in context
        </StateLink>
        <a href={hit.href} aria-label={`Open chapter: ${hit.label}`} className={action}>
          Open chapter
        </a>
        <a
          href={compareHref(hit.chapter.book, hit.chapter.number, hit.marked)}
          aria-label={`Compare: ${hit.label}`}
          className={action}
        >
          Compare
        </a>
        {canList && (
          <CrossReferencesToggle
            label={hit.label}
            open={open}
            controls={listId}
            onToggle={() => setOpen((value) => !value)}
          />
        )}
      </div>
      {open && <CrossReferences hit={hit} id={listId} />}
    </li>
  );
}
