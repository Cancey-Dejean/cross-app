"use client";

import { CircleAlert, Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { exampleQuestion } from "../_shared/scripture";
import { href, type Outcome, type Params } from "./state";

/** Placeholders shaped like result rows. */
export function LoadingRows() {
  return (
    <div aria-hidden className="flex flex-col">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex flex-col gap-3 border-b border-border p-4">
          <Skeleton className="h-5 w-2/5 bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-full bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-11/12 bg-border motion-reduce:animate-none" />
          <Skeleton className="h-4 w-3/4 bg-border motion-reduce:animate-none" />
        </div>
      ))}
    </div>
  );
}

export function LoadingPane() {
  return (
    <div aria-hidden className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Skeleton className="h-8 w-1/3 motion-reduce:animate-none" />
      <Skeleton className="mb-4 h-4 w-1/2 motion-reduce:animate-none" />
      {Array.from({ length: 9 }, (_, line) => (
        <Skeleton key={line} className="h-5 w-full motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="m-4 flex flex-col items-start gap-3 rounded-lg border border-dashed border-input p-5">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </div>
  );
}

/** Everything that can replace the result list. */
export function OutcomeNotice({ outcome, params }: { outcome: Outcome; params: Params }) {
  const retry = href({ ...params, demo: undefined });

  if (outcome.kind === "no-results") {
    return (
      <Notice title="No passages found">
        <p className="text-sm text-muted-foreground">
          Try fewer words or a different term, or enter a reference such as Acts 10:9. This prototype only
          holds results for pork, pigs and swine.
        </p>
        <a className="text-sm font-medium underline underline-offset-4" href={href({ q: exampleQuestion })}>
          Try: {exampleQuestion}
        </a>
      </Notice>
    );
  }
  if (outcome.kind === "bad-reference") {
    return (
      <Notice title="That reference wasn’t found">
        <p className="text-sm text-muted-foreground">{outcome.message}</p>
      </Notice>
    );
  }
  if (outcome.kind === "error" || outcome.kind === "limited") {
    const limited = outcome.kind === "limited";
    return (
      <div className="m-4">
        <Alert variant="destructive" className="gap-y-2 p-4">
          <CircleAlert aria-hidden />
          <AlertTitle>{limited ? "Too many searches" : "Search didn’t finish"}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>
              {limited
                ? "Wait [wait time], then try again. Your question is still in the search field."
                : "Something went wrong on our side. Your question is still in the search field."}
            </span>
            <Button variant="outline" className="h-11 border-input bg-card text-foreground lg:h-9" nativeButton={false} render={<a href={retry} />}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  return null;
}

/** Degraded mode: results exist, but meaning-based search did not run. */
export function KeywordOnlyBanner({ params }: { params: Params }) {
  return (
    <Alert role="note" className="rounded-none border-x-0 border-t-0 border-b-input bg-muted px-4 py-3">
      <Info aria-hidden />
      <AlertTitle>Keyword matches only</AlertTitle>
      <AlertDescription>
        Search by meaning is unavailable, so related passages that use other words may be missing.{" "}
        <a href={href({ ...params, demo: undefined })}>Try again</a>
      </AlertDescription>
    </Alert>
  );
}
