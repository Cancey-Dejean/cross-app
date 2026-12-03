"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import type { SearchHit } from "../../../convex/lib/search/hits";
import { MarkedChapter } from "./marked-chapter";

/**
 * Narrow screens: the chosen result's chapter in a panel over the results, so
 * the reader keeps their place. Escape, the close button or Back closes it.
 */
export function ReadingPanel({ hit, onClose }: { hit: SearchHit | null; onClose: () => void }) {
  return (
    <Sheet open={hit !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="max-h-[85dvh] overscroll-contain">
        {hit && (
          <>
            <SheetHeader>
              <SheetTitle>
                {hit.chapter.title} {hit.chapter.number}
              </SheetTitle>
              <SheetDescription>
                {hit.translation.name} · highlighted: {hit.label}
              </SheetDescription>
            </SheetHeader>
            <a
              href={hit.href}
              className="inline-flex min-h-11 items-center self-start px-4 text-sm font-medium text-primary underline underline-offset-4"
            >
              Open chapter
            </a>
            {/* Focusable so keyboard users can scroll the chapter. */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Chapter text"
              className="overflow-y-auto px-5 pb-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <MarkedChapter key={hit.key} hit={hit} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
