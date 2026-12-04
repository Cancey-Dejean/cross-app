/**
 * OpenAI embeddings over HTTPS (POST /v1/embeddings), without the SDK.
 *
 * One call is one request. Callers decide whether to retry with `withRetry`:
 * only 429, 5xx and network failures are retryable. A response that does not
 * match the request is not, since asking again would pay for the same tokens.
 */
import { fetchBody } from "../../http";
import { FetchError } from "../../retry";
import type { EmbeddingProvider, ModelIdentity } from "../types";
import { assertVector } from "../vectors";

export const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";

/**
 * Below the API's 2,048 inputs per request, so that a response stays well
 * within an action's memory: 256 vectors of 1,536 numbers is about 8 MB of JSON.
 */
export const MAX_INPUTS = 256;

const LIMITS = {
  timeoutMs: 60_000,
  maxBytes: 16_000_000,
  errorDetail: true,
};

/**
 * A searcher is waiting, so a query vector gets less time. Past it, search
 * goes on with keyword results.
 */
export const QUERY_TIMEOUT_MS = 5_000;
const QUERY_LIMITS = { ...LIMITS, timeoutMs: QUERY_TIMEOUT_MS, maxBytes: 200_000 };

/** A response we cannot use. Retrying would not change it. */
function rejected(message: string): never {
  throw new FetchError(`OpenAI embeddings: ${message}`, false);
}

export function openAiProvider(
  identity: ModelIdentity,
  apiKey: string,
  send: typeof fetch = fetch,
): EmbeddingProvider {
  async function embed(texts: readonly string[], limits = LIMITS) {
    if (!texts.length || texts.length > MAX_INPUTS) {
      throw new Error(`Send 1 to ${MAX_INPUTS} texts, not ${texts.length}`);
    }
    if (!texts.every((text) => typeof text === "string" && text.trim())) {
      throw new Error("Texts to embed must not be empty");
    }
    const body = await fetchBody(
      OPENAI_EMBEDDINGS_URL,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: identity.model,
          input: texts,
          dimensions: identity.dimensions,
          encoding_format: "float",
        }),
      },
      limits,
      send,
    );
    return readResponse(body, texts.length, identity);
  }

  return {
    identity,
    embedDocuments: (texts) => embed(texts),
    async embedQuery(text) {
      const { vectors, tokens } = await embed([text], QUERY_LIMITS);
      return { vector: vectors[0], tokens };
    },
  };
}

/** Checks a response body and returns its vectors in input order. */
export function readResponse(body: string, count: number, identity: ModelIdentity) {
  let payload: {
    model?: unknown;
    data?: unknown;
    usage?: { prompt_tokens?: unknown };
  };
  try {
    payload = JSON.parse(body);
  } catch {
    rejected("the response is not JSON");
  }
  if (payload?.model !== identity.model) {
    rejected(`asked for ${identity.model}, got ${String(payload?.model)}`);
  }
  if (!Array.isArray(payload.data) || payload.data.length !== count) {
    rejected(`expected ${count} vectors`);
  }
  // The API reference does not promise input order, so place each by `index`.
  const vectors = new Array<number[]>(count);
  for (const item of payload.data as { index?: unknown; embedding?: unknown }[]) {
    const index = item?.index;
    if (!Number.isInteger(index) || (index as number) < 0 || (index as number) >= count) {
      rejected(`vector index ${String(index)} is out of range`);
    }
    if (vectors[index as number]) rejected(`vector index ${String(index)} repeats`);
    try {
      assertVector(item.embedding, identity.dimensions);
    } catch (error) {
      rejected(`vector ${String(index)}: ${(error as Error).message}`);
    }
    vectors[index as number] = item.embedding as number[];
  }
  const tokens = payload.usage?.prompt_tokens;
  if (!Number.isInteger(tokens) || (tokens as number) < 0) {
    rejected("the response has no token count");
  }
  return { vectors, tokens: tokens as number };
}
