"use client";

import { useEffect, useState } from "react";

import { isRateLimited } from "../../../convex/lib/search/errors";
import type { SearchResponse } from "../../../convex/search";
import { visitorId } from "@/lib/visitor";

export type SearchStatus =
  | { status: "loading" }
  | { status: "done"; response: SearchResponse }
  | { status: "limited"; retryAfterSeconds: number }
  | { status: "failed" };

/** Asks `/api/search`, which calls Convex for the browser (ADR 0015). */
async function ask(
  query: string,
  testament: "old" | "new" | undefined,
  bookKey: string | undefined,
  signal: AbortSignal,
): Promise<SearchStatus> {
  const response = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, filters: { testament, bookKey }, visitor: visitorId() }),
    signal,
  });
  const body: unknown = await response.json().catch(() => null);
  if (response.ok && body !== null) return { status: "done", response: body as SearchResponse };
  if (response.status === 429 && isRateLimited(body)) {
    return { status: "limited", retryAfterSeconds: body.retryAfterSeconds };
  }
  return { status: "failed" };
}

/**
 * Runs a search whenever the query or filters change, and again on `retry`.
 * Only the latest request's answer is kept, so a slow answer to an older
 * search never replaces a newer one; an older request is cancelled.
 */
export function useSearch(query: string, testament?: "old" | "new", bookKey?: string) {
  const [attempt, setAttempt] = useState(0);
  const request = JSON.stringify([query, testament, bookKey, attempt]);
  const [answer, setAnswer] = useState<{ request: string; result: SearchStatus } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    ask(query, testament, bookKey, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setAnswer({ request, result });
      },
      () => {
        if (!controller.signal.aborted) setAnswer({ request, result: { status: "failed" } });
      },
    );
    return () => controller.abort();
  }, [query, testament, bookKey, request]);

  const state: SearchStatus =
    answer?.request === request ? answer.result : { status: "loading" };
  return { state, retry: () => setAttempt((n) => n + 1) };
}
