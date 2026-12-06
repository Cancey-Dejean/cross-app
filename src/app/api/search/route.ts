/**
 * The search page's way to Convex (ADR 0015). It adds what the browser cannot
 * be trusted to give: the gateway secret, and a keyed hash of the caller's IP
 * address for its limit. Nothing here logs or keeps the query.
 *
 * Answers: 200 with the search response; 429 with `{ code: "rate-limited",
 * retryAfterSeconds }` and `Retry-After`; 400 for a malformed request; 503
 * when search is not set up; 504 past the time limit; 502 for anything else.
 */
import { fetchAction } from "convex/nextjs";
import { ConvexError } from "convex/values";

import { api } from "../../../../convex/_generated/api";
import { isRateLimited } from "../../../../convex/lib/search/errors";
import { MIN_SECRET_LENGTH } from "../../../../convex/lib/search/gateway";
import { addressKey, clientAddress, readSearchRequest } from "@/lib/search-gateway";

/** A query is at most 2,000 characters; the rest is small. */
const MAX_BODY_BYTES = 16 * 1024;

/** Longer than a search takes with a slow embedding (5 seconds), and its retries. */
const SEARCH_TIMEOUT_MS = 15_000;

/** The platform's limit for this route, in seconds: past the timeout above. */
export const maxDuration = 20;

const NO_STORE = { "Cache-Control": "no-store" };

function answer(status: number, body: unknown, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

class Timeout extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Timeout()), ms);
  });
  return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}

async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return null;
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const secret = process.env.SEARCH_GATEWAY_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return answer(503, { code: "not-set-up" });
  }
  const search = readSearchRequest(await readBody(request));
  if (!search) return answer(400, { code: "bad-request" });

  const address = clientAddress(request.headers);
  const key = address ? await addressKey(address, secret) : null;
  try {
    const response = await withTimeout(
      fetchAction(api.search.search, {
        ...search,
        ...(key && { address: key }),
        gateway: secret,
      }),
      SEARCH_TIMEOUT_MS,
    );
    return answer(200, response);
  } catch (error) {
    if (error instanceof ConvexError && isRateLimited(error.data)) {
      return answer(429, error.data, { "Retry-After": String(error.data.retryAfterSeconds) });
    }
    // What went wrong, never the request: Convex's own logs have the cause.
    if (error instanceof Timeout) {
      console.warn("Search took longer than the time limit");
      return answer(504, { code: "timeout" });
    }
    console.warn("Search failed in Convex");
    return answer(502, { code: "failed" });
  }
}
