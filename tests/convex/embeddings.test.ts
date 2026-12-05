// The embedding provider contract and the OpenAI adapter, against a fake
// `fetch`. No request leaves the test and no API key is needed.
import { describe, expect, test, vi } from "vitest";

import {
  ALLOWED_MODELS,
  createProvider,
  findAllowedModel,
} from "../../convex/lib/embeddings/factory";
import {
  MAX_INPUTS,
  OPENAI_EMBEDDINGS_URL,
  QUERY_TIMEOUT_MS,
} from "../../convex/lib/embeddings/providers/openai";
import { assertVector } from "../../convex/lib/embeddings/vectors";
import { FetchError } from "../../convex/lib/retry";

const MODEL = ALLOWED_MODELS[0];
const KEY = "sk-test-not-a-real-key";
const ENV = { OPENAI_API_KEY: KEY };

/** A vector of the model's length whose first value marks which one it is. */
function vector(mark: number, length = MODEL.dimensions) {
  return Array.from({ length }, (_, i) => (i === 0 ? mark : 0));
}

function reply(body: unknown, init: ResponseInit = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return vi.fn<typeof fetch>(async () => new Response(text, init));
}

function success(vectors: number[][], options: { order?: number[]; model?: string } = {}) {
  const order = options.order ?? vectors.map((_, i) => i);
  return reply({
    object: "list",
    model: options.model ?? MODEL.model,
    data: order.map((index) => ({
      object: "embedding",
      index,
      embedding: vectors[index],
    })),
    usage: { prompt_tokens: 7, total_tokens: 7 },
  });
}

async function rejection(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(Error);
  return error as Error;
}

describe("factory", () => {
  test("builds a provider for an allowlisted configuration", () => {
    const provider = createProvider(MODEL, ENV, success([]));
    expect(provider.identity).toMatchObject({
      provider: "openai",
      model: "text-embedding-3-small",
      dimensions: 1536,
    });
  });

  test.each([
    ["dimensions", { dimensions: 512 }],
    ["model", { model: "text-embedding-ada-002" }],
    ["revision", { revision: "other" }],
    ["preprocessing version", { preprocessingVersion: "2" }],
    ["provider", { provider: "ollama" }],
  ])("refuses a configuration with a different %s", (_, change) => {
    const identity = { ...MODEL, ...change };
    expect(findAllowedModel(identity)).toBeUndefined();
    expect(() => createProvider(identity, ENV)).toThrow(/not allowlisted/);
  });

  test.each([{}, { OPENAI_API_KEY: "  " }])(
    "refuses to start without an API key",
    (env) => {
      expect(() => createProvider(MODEL, env)).toThrow("OPENAI_API_KEY is not set");
    },
  );
});

describe("the Phase 7 target", () => {
  const TARGET = ALLOWED_MODELS.find((model) => model.model === "text-embedding-3-large")!;

  test("is the larger model at the same size, sharing the first model's table", () => {
    expect(TARGET).toMatchObject({
      provider: "openai",
      dimensions: MODEL.dimensions,
      routingKey: MODEL.routingKey,
    });
  });

  test("asks the API for its own model, shortened to 1,536 numbers", async () => {
    const send = success([vector(1)], { model: TARGET.model });
    const { vectors } = await createProvider(TARGET, ENV, send).embedDocuments(["first"]);
    expect(vectors).toEqual([vector(1)]);
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({
      model: "text-embedding-3-large",
      dimensions: 1536,
    });
  });

  test("refuses a reply from the first model", async () => {
    const send = success([vector(1)]);
    const error = await rejection(
      createProvider(TARGET, ENV, send).embedDocuments(["first"]),
    );
    expect(error.message).toMatch(/got text-embedding-3-small/);
  });
});

describe("OpenAI request", () => {
  test("posts the model, texts and dimensions with the key in a header", async () => {
    const send = success([vector(1), vector(2)]);
    await createProvider(MODEL, ENV, send).embedDocuments(["first", "second"]);

    expect(send).toHaveBeenCalledOnce();
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(OPENAI_EMBEDDINGS_URL);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${KEY}`);
    expect(JSON.parse(String(init?.body))).toEqual({
      model: "text-embedding-3-small",
      input: ["first", "second"],
      dimensions: 1536,
      encoding_format: "float",
    });
  });

  test.each([
    ["no texts", []],
    ["too many texts", Array(MAX_INPUTS + 1).fill("text")],
    ["an empty text", ["text", ""]],
    ["a blank text", ["   "]],
  ])("sends nothing for %s", async (_, texts) => {
    const send = success([]);
    await rejection(createProvider(MODEL, ENV, send).embedDocuments(texts));
    expect(send).not.toHaveBeenCalled();
  });
});

describe("OpenAI response", () => {
  test("returns vectors in input order, placed by index", async () => {
    const vectors = [vector(1), vector(2), vector(3)];
    const provider = createProvider(MODEL, ENV, success(vectors, { order: [2, 0, 1] }));
    const result = await provider.embedDocuments(["a", "b", "c"]);
    expect(result.vectors.map((v) => v[0])).toEqual([1, 2, 3]);
    expect(result.tokens).toBe(7);
  });

  test("a query returns one vector", async () => {
    const provider = createProvider(MODEL, ENV, success([vector(4)]));
    const result = await provider.embedQuery("who is my neighbor");
    expect(result.vector).toHaveLength(1536);
    expect(result.vector[0]).toBe(4);
    expect(result.tokens).toBe(7);
  });

  const bad: [string, ReturnType<typeof reply>, RegExp][] = [
    ["a vector that is too short", success([vector(1, 1535)]), /1536 finite numbers/],
    ["a vector that is too long", success([vector(1, 1537)]), /1536 finite numbers/],
    [
      "a vector with a non-number",
      success([[null as unknown as number, ...vector(0, 1535)]]),
      /1536 finite numbers/,
    ],
    ["another model", success([vector(1)], { model: "text-embedding-3-large" }), /got text-embedding-3-large/],
    ["the wrong number of vectors", success([vector(1), vector(2)]), /expected 1 vectors/],
    ["a repeated index", success([vector(1), vector(2)], { order: [0, 0] }), /repeats/],
    ["an index out of range", success([vector(1)], { order: [1] }), /out of range/],
    [
      "no token count",
      reply({ model: MODEL.model, data: [{ index: 0, embedding: vector(1) }] }),
      /no token count/,
    ],
    ["a body that is not JSON", reply("<html>"), /not JSON/],
  ];

  test.each(bad)("rejects %s, without retrying", async (name, send, message) => {
    const texts = name === "a repeated index" ? ["a", "b"] : ["a"];
    const error = await rejection(createProvider(MODEL, ENV, send).embedDocuments(texts));
    expect(error).toBeInstanceOf(FetchError);
    expect((error as FetchError).retryable).toBe(false);
    expect(error.message).toMatch(message);
  });
});

describe("OpenAI errors", () => {
  test("a query vector that takes too long is given up on", async () => {
    vi.useFakeTimers();
    try {
      // Answers only when the request is aborted.
      const send = vi.fn<typeof fetch>(
        (_, init) =>
          new Promise((_, fail) =>
            init!.signal!.addEventListener("abort", () => fail(new Error("aborted"))),
          ),
      );
      const pending = rejection(createProvider(MODEL, ENV, send).embedQuery("text"));
      await vi.advanceTimersByTimeAsync(QUERY_TIMEOUT_MS - 1);
      expect(send.mock.calls[0][1]!.signal!.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect((await pending).message).toBe("aborted");
      expect(QUERY_TIMEOUT_MS).toBeLessThanOrEqual(5_000);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a rate limit is retryable and keeps the requested wait", async () => {
    const send = reply({ error: { message: "Rate limit reached" } }, {
      status: 429,
      headers: { "retry-after": "3" },
    });
    const error = await rejection(createProvider(MODEL, ENV, send).embedQuery("text"));
    expect(error).toBeInstanceOf(FetchError);
    expect((error as FetchError).retryable).toBe(true);
    expect((error as FetchError).retryAfterMs).toBe(3000);
  });

  test("a server error is retryable", async () => {
    const send = reply("upstream failed", { status: 503 });
    const error = await rejection(createProvider(MODEL, ENV, send).embedQuery("text"));
    expect((error as FetchError).retryable).toBe(true);
  });

  test("a bad request is not retryable, and the message never holds the key", async () => {
    const send = reply({ error: { message: "This model's maximum context length is 8192 tokens" } }, {
      status: 400,
    });
    const error = await rejection(createProvider(MODEL, ENV, send).embedQuery("text"));
    expect((error as FetchError).retryable).toBe(false);
    expect(error.message).toMatch(/HTTP 400 .*maximum context length/);
    expect(error.message).not.toContain(KEY);
  });
});

describe("assertVector", () => {
  test("accepts finite numbers of the right length", () => {
    expect(() => assertVector(vector(0.5), 1536)).not.toThrow();
  });

  test.each([
    ["a non-array", "1,2,3"],
    ["infinity", [Infinity, ...vector(0, 1535)]],
    ["NaN", [NaN, ...vector(0, 1535)]],
    ["a string", ["1", ...vector(0, 1535)]],
  ])("rejects %s", (_, value) => {
    expect(() => assertVector(value, 1536)).toThrow("1536 finite numbers");
  });
});
