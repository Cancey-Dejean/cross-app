"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

/**
 * A page that failed while loading or reading from Convex, in place of Next's
 * bare error screen. Production hides the cause; Convex's logs have it.
 * Focus moves to the heading, since what had focus is gone.
 */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-1 flex-col bg-card">
      <title>Page didn’t load · Cross App</title>
      <header className="border-b border-border px-4 py-1">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3 px-5 py-10">
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none">
          This page didn’t load
        </h1>
        <p className="text-muted-foreground">
          Something went wrong on our side. Try again in a moment.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Button className="h-11 lg:h-9" onClick={() => retry()}>
            Try again
          </Button>
          <Link href="/" className="text-sm font-medium underline underline-offset-4">
            Search the Bible
          </Link>
        </div>
      </main>
    </div>
  );
}
