"use client";

import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";

import { api } from "../../../convex/_generated/api";
import { isRateLimited } from "../../../convex/lib/search/errors";
import type { SearchResponse } from "../../../convex/search";
import { visitorId } from "@/lib/visitor";

export type SearchStatus =
  | { status: "loading" }
  | { status: "done"; response: SearchResponse }
  | { status: "limited"; retryAfterSeconds: number }
  | { status: "failed" };

/**
 * Runs a search whenever the query or filters change, and again on `retry`.
 * Only the latest request's answer is kept, so a slow answer to an older
 * search never replaces a newer one.
 */
export function useSearch(query: string, testament?: "old" | "new", bookKey?: string) {
  const search = useAction(api.search.search);
  const [attempt, setAttempt] = useState(0);
  const request = JSON.stringify([query, testament, bookKey, attempt]);
  const [answer, setAnswer] = useState<{ request: string; result: SearchStatus } | null>(null);

  useEffect(() => {
    let latest = true;
    search({ query, filters: { testament, bookKey }, visitor: visitorId() }).then(
      (response) => {
        if (latest) setAnswer({ request, result: { status: "done", response } });
      },
      (error: unknown) => {
        if (!latest) return;
        const data = error instanceof ConvexError ? error.data : null;
        const result: SearchStatus = isRateLimited(data)
          ? { status: "limited", retryAfterSeconds: data.retryAfterSeconds }
          : { status: "failed" };
        setAnswer({ request, result });
      },
    );
    return () => {
      latest = false;
    };
  }, [search, query, testament, bookKey, request]);

  const state: SearchStatus =
    answer?.request === request ? answer.result : { status: "loading" };
  return { state, retry: () => setAttempt((n) => n + 1) };
}
