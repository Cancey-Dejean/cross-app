"use client";

import { cn } from "@/lib/utils";
import { reference, versesOf, type Passage } from "../_shared/scripture";
import { compareHref } from "../_shared/translations";
import { href, type Params } from "./state";

const action =
  "relative z-10 inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-8";

export function ResultRow({
  passage,
  params,
  selected,
  matchLabel,
  onLater,
}: {
  passage: Passage;
  params: Params;
  selected: boolean;
  /** Said in words, never by color alone. */
  matchLabel?: string;
  /** For actions whose screens belong to a later design task. */
  onLater: (message: string) => void;
}) {
  const name = reference(passage);
  const open = href({ ...params, p: passage.id, read: "1" });
  return (
    <li
      className={cn(
        "relative flex flex-col gap-1.5 border-b border-l-4 border-b-border border-l-transparent px-4 pt-4 pb-2 hover:bg-card",
        selected && "border-l-primary bg-card",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-semibold">
          {/* The ::after stretches this link over the whole row. */}
          <a
            id={`result-${passage.id}`}
            href={open}
            aria-current={selected ? "true" : undefined}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
          >
            {name}
          </a>
        </h3>
        <span className="text-xs text-muted-foreground">
          {matchLabel && `${matchLabel} · `}BSB
        </span>
      </div>
      <p className="scripture line-clamp-3 text-base leading-7 break-words">
        {versesOf(passage).map((v) => v.text).join(" ")}
      </p>
      <div className="-ml-2 flex flex-wrap gap-x-1">
        <a href={open} className={action}>
          Read in context<span className="sr-only">: {name}</span>
        </a>
        <a href={compareHref(passage.bookId, passage.from, passage.to)} className={action}>
          Compare<span className="sr-only">: {name}</span>
        </a>
        <button type="button" className={action} onClick={() => onLater("Cross-references are designed in P0.6.")}>
          Cross-references<span className="sr-only">: {name}</span>
        </button>
      </div>
    </li>
  );
}
