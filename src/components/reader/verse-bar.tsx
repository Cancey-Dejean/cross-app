"use client";

import { Link2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

import { clearTargetVerse } from "./use-target-verse";

/** Actions for the targeted verse, within thumb reach on phones. */
export function VerseBar({
  label,
  notes,
  compareHref,
  exploreHref,
  takeFocus,
  onClear,
}: {
  /** The verse's reference, such as Mark 7:16. */
  label: string;
  /** How translations differ here, such as "not in the BSB". */
  notes: string[];
  /** The comparison of this verse in every translation. */
  compareHref: string;
  /** The cross-reference graph from this verse, if it may be shown. */
  exploreHref: string | null;
  takeFocus: boolean;
  onClear: () => void;
}) {
  const [status, setStatus] = useState("");
  const copy = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) copy.current?.focus({ preventScroll: true });
  }, [takeFocus]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatus("Link copied");
    } catch {
      setStatus("Couldn’t copy. Copy the address from your browser.");
    }
  }

  return (
    <section
      aria-label="Selected verse"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-input bg-card px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-lg"
    >
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
        <p className="w-full text-sm font-semibold sm:mr-auto sm:w-auto">
          {label}
          {notes.map((note) => (
            <span key={note} className="font-normal text-muted-foreground">
              {" "}
              · {note}
            </span>
          ))}
        </p>
        <Button ref={copy} className="h-11 lg:h-9" onClick={copyLink}>
          <Link2 data-icon="inline-start" aria-hidden />
          Copy link
        </Button>
        {/* A plain link that looks like the other actions: it opens another page. */}
        <a
          href={compareHref}
          className={buttonVariants({ variant: "outline", className: "h-11 border-input lg:h-9" })}
        >
          Compare
        </a>
        {exploreHref && (
          <a
            href={exploreHref}
            className={buttonVariants({ variant: "outline", className: "h-11 border-input lg:h-9" })}
          >
            Cross-references
          </a>
        )}
        <Button
          variant="ghost"
          aria-label="Clear selected verse"
          className="size-11 lg:size-9"
          onClick={() => {
            clearTargetVerse();
            onClear();
          }}
        >
          <X aria-hidden />
        </Button>
        <p role="status" className="w-full text-sm text-muted-foreground empty:hidden">
          {status}
        </p>
      </div>
    </section>
  );
}
