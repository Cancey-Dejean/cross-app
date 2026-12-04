"use client";

import { useQuery } from "convex/react";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { api } from "../../../convex/_generated/api";
import { verseLabel } from "../../../convex/lib/explore";
import { exploreHref } from "../../../convex/lib/links";
import type { SearchHit } from "../../../convex/lib/search/hits";
import { CrossReferenceCredit } from "./cross-reference-credit";

/** References shown before “Show more”. */
const FIRST = 5;

const buttonClass =
  "inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-8";

/**
 * One passage's published cross-references, in OpenBible.info's order, with
 * the credit. Loaded only when opened. Scores are never shown.
 */
export function CrossReferences({ hit, id }: { hit: SearchHit; id: string }) {
  const answer = useQuery(api.related.forPassage, { span: hit.span });
  const [all, setAll] = useState(false);

  let body;
  if (answer === undefined) {
    body = <p role="status">Loading cross-references…</p>;
  } else if (answer.status === "too-long") {
    body = <p>Cross-references are listed for passages of up to {answer.limit} verses.</p>;
  } else if (answer.status !== "ok" || answer.items.length === 0) {
    body = <p>No cross-references are stored for {hit.label}.</p>;
  } else {
    const items = all ? answer.items : answer.items.slice(0, FIRST);
    const more = answer.items.length - items.length;
    body = (
      <>
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item.key} className="flex flex-col">
              <span>
                <a href={item.href} className="font-medium text-primary underline-offset-4 hover:underline">
                  {item.label}
                </a>{" "}
                <span className="text-xs text-muted-foreground">{item.translation.shortName}</span>
              </span>
              <span className="line-clamp-2 font-scripture leading-6 break-words">{item.text}</span>
            </li>
          ))}
        </ul>
        {more > 0 && (
          <button type="button" className={`-ml-2 self-start ${buttonClass}`} onClick={() => setAll(true)}>
            Show {more} more
          </button>
        )}
        <p className="text-xs text-muted-foreground">
          {answer.total > answer.items.length
            ? `The first ${answer.items.length} of ${answer.total}, in OpenBible.info’s order.`
            : "In OpenBible.info’s order."}
        </p>
        {/* The graph starts from one verse: the passage's first. */}
        <a href={exploreHref(hit.span.start)} className={`-ml-2 self-start ${buttonClass}`}>
          Open graph from {verseLabel(hit.span.start)}
        </a>
        {answer.credit && <CrossReferenceCredit credit={answer.credit} />}
      </>
    );
  }

  return (
    <section
      id={id}
      aria-label={`Cross-references of ${hit.label}`}
      // Above the row's stretched link, so its own links can be used.
      className="relative z-10 mb-2 flex flex-col gap-2 border-l-2 border-border pl-3 text-sm"
    >
      {body}
    </section>
  );
}

/** The row action that opens and closes the list. */
export function CrossReferencesToggle({
  label,
  open,
  controls,
  onToggle,
}: {
  label: string;
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`Cross-references: ${label}`}
      className={`relative z-10 gap-1 ${buttonClass}`}
      onClick={onToggle}
    >
      Cross-references
      <ChevronDown aria-hidden className={`size-4 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
    </button>
  );
}
