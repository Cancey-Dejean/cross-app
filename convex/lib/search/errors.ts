/**
 * Errors the search page explains in its own words. They travel as
 * `ConvexError` data, so the page can tell them from failures.
 */
export type RateLimited = { code: "rate-limited"; retryAfterSeconds: number };

export function isRateLimited(data: unknown): data is RateLimited {
  return (
    typeof data === "object" &&
    data !== null &&
    (data as { code?: unknown }).code === "rate-limited" &&
    typeof (data as { retryAfterSeconds?: unknown }).retryAfterSeconds === "number"
  );
}
