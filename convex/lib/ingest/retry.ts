/** Retry with exponential backoff and full jitter, and bounded concurrency. */
export class FetchError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "FetchError";
  }
}

export const RETRY = { attempts: 5, baseMs: 500, maxMs: 15_000 };

/** Uniform between zero and the capped exponential delay. */
export function backoffMs(attempt: number, random = Math.random) {
  return Math.floor(random() * Math.min(RETRY.maxMs, RETRY.baseMs * 2 ** attempt));
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

export async function withRetry<T>(task: () => Promise<T>, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      const retryable = !(error instanceof FetchError) || error.retryable;
      if (!retryable || attempt + 1 >= RETRY.attempts) throw error;
      const asked = error instanceof FetchError ? error.retryAfterMs : undefined;
      await wait(Math.min(RETRY.maxMs, asked ?? backoffMs(attempt)));
    }
  }
}

/** Like `Promise.allSettled`, with at most `limit` tasks running. */
export async function mapSettled<In, Out>(
  items: readonly In[],
  limit: number,
  task: (item: In) => Promise<Out>,
) {
  const results = new Array<PromiseSettledResult<Out>>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { status: "fulfilled", value: await task(items[index]) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
