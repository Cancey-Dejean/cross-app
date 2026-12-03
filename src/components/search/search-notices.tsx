"use client";

import { CircleAlert, Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { searchHref } from "@/lib/search-url";

import { StateLink } from "./state-link";

export const EXAMPLE_QUESTION = "What does the Bible say about eating pork?";

/** A dashed box that takes the place of results. */
function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="m-4 flex flex-col items-start gap-3 rounded-lg border border-dashed border-input p-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </div>
  );
}

const linkClass = "text-sm font-medium underline underline-offset-4";

export function NoResults() {
  return (
    <Notice title="No passages found">
      <p className="text-sm text-muted-foreground">
        Try fewer words or a different term, or enter a reference such as Acts 10:9.
      </p>
      <Link className={linkClass} href={searchHref({ q: EXAMPLE_QUESTION })}>
        Try: {EXAMPLE_QUESTION}
      </Link>
    </Notice>
  );
}

export function FilteredToNothing({ clearHref }: { clearHref: string }) {
  return (
    <Notice title="Nothing in this part of the Bible">
      <StateLink className={linkClass} href={clearHref}>
        Clear filters
      </StateLink>
    </Notice>
  );
}

export function ReferenceNotFound({ message }: { message: string }) {
  return (
    <Notice title="That reference wasn’t found">
      <p className="text-sm text-muted-foreground">{message}.</p>
    </Notice>
  );
}

export function QueryRefused({ message }: { message: string }) {
  return (
    <Notice title="Check the search">
      <p className="text-sm text-muted-foreground">{message}.</p>
    </Notice>
  );
}

export function EmptyQuery() {
  return (
    <Notice title="Search the Bible">
      <p className="text-sm text-muted-foreground">
        Type a question, a topic or a reference in the search field.
      </p>
    </Notice>
  );
}

/** The search failed or was refused for now. The question stays in the field. */
export function SearchFailed({
  retryAfterSeconds,
  onRetry,
}: {
  /** Set when too many searches were made: how long to wait. */
  retryAfterSeconds?: number;
  onRetry: () => void;
}) {
  const limited = retryAfterSeconds !== undefined;
  const wait =
    retryAfterSeconds === 1 ? "1 second" : `${retryAfterSeconds} seconds`;
  return (
    <div className="m-4">
      <Alert variant="destructive" className="gap-y-2 p-4">
        <CircleAlert aria-hidden />
        <AlertTitle>{limited ? "Too many searches" : "Search didn’t finish"}</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <span>
            {limited
              ? `Wait ${wait}, then try again. Your question is still in the search field.`
              : "Something went wrong on our side. Your question is still in the search field."}
          </span>
          <Button
            variant="outline"
            className="h-11 border-input bg-card text-foreground lg:h-9"
            onClick={onRetry}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}

/** Degraded mode: results exist, but search by meaning did not run. */
export function KeywordOnlyNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert role="note" className="rounded-none border-x-0 border-t-0 border-b-input bg-muted px-4 py-3">
      <Info aria-hidden />
      <AlertTitle>Keyword matches only</AlertTitle>
      <AlertDescription>
        Search by meaning is unavailable, so related passages that use other words may be missing.{" "}
        <button type="button" onClick={onRetry} className="underline underline-offset-4">
          Try again
        </button>
      </AlertDescription>
    </Alert>
  );
}
