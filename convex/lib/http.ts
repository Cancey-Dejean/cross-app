/**
 * Outgoing HTTP requests with a time limit and a size limit. A failed status
 * becomes a `FetchError` that `withRetry` retries only for 429 and 5xx,
 * waiting as long as a `Retry-After` header asks.
 */
import { FetchError } from "./retry";

export type Limits = {
  timeoutMs: number;
  maxBytes: number;
  /** Add the start of an error response's body to the message. */
  errorDetail?: boolean;
};

const DETAIL_CHARS = 300;

export async function fetchBody(
  url: string,
  init: RequestInit,
  limits: Limits,
  send: typeof fetch = fetch,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limits.timeoutMs);
  try {
    const response = await send(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      const detail = limits.errorDetail
        ? (await response.text().catch(() => "")).slice(0, DETAIL_CHARS)
        : "";
      throw new FetchError(
        `HTTP ${response.status} for ${url}${detail ? `: ${detail}` : ""}`,
        response.status === 429 || response.status >= 500,
        retryAfter > 0 ? retryAfter * 1000 : undefined,
      );
    }
    const body = await response.text();
    if (body.length > limits.maxBytes) {
      throw new FetchError(`Response too large for ${url}`, false);
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}
