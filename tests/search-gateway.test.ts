// `/api/search` and its helpers (ADR 0015): the browser's way to Convex's
// search, which adds the gateway secret and a keyed hash of the IP address.
import { ConvexError } from "convex/values";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { isAddressKey } from "../convex/lib/search/gateway";
import {
  addressBlock,
  addressKey,
  clientAddress,
  readSearchRequest,
} from "../src/lib/search-gateway";

const fetchAction = vi.hoisted(() => vi.fn());
vi.mock("convex/nextjs", () => ({ fetchAction }));

const { POST } = await import("../src/app/api/search/route");

const SECRET = "route-test-secret-0123456789abcdef";
const VISITOR = "00000000-0000-4000-8000-000000000001";

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/search", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const valid = { query: "lord", filters: { testament: "old" }, visitor: VISITOR };

beforeEach(() => {
  vi.stubEnv("SEARCH_GATEWAY_SECRET", SECRET);
  vi.stubEnv("VERCEL", "");
  fetchAction.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("the caller's address", () => {
  const headers = new Headers({
    "x-vercel-forwarded-for": "203.0.113.7",
    "x-real-ip": "198.51.100.1",
    "x-forwarded-for": "198.51.100.2, 10.0.0.1",
  });

  test("is read only on Vercel, which sets the headers itself", () => {
    expect(clientAddress(headers, false)).toBeNull();
    expect(clientAddress(headers, true)).toBe("203.0.113.7");
  });

  test("falls back to the other headers Vercel sets, first address first", () => {
    expect(clientAddress(new Headers({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }), true)).toBe(
      "198.51.100.2",
    );
    expect(clientAddress(new Headers(), true)).toBeNull();
  });

  test.each([
    ["203.0.113.7", "203.0.113.7"],
    [" 203.0.113.007 ", "203.0.113.7"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    ["0:0:0:0:0:ffff:203.0.113.7", "203.0.113.7"],
    ["2001:db8:85a3:8d3:1319:8a2e:370:7348", "2001:0db8:85a3:08d3::/64"],
    ["2001:DB8:85A3:8D3::1", "2001:0db8:85a3:08d3::/64"],
    ["2001:db8::1", "2001:0db8:0000:0000::/64"],
    ["fe80::1%eth0", "fe80:0000:0000:0000::/64"],
    ["::1", "0000:0000:0000:0000::/64"],
  ])("%s is limited as %s", (address, block) => {
    expect(addressBlock(address)).toBe(block);
  });

  test.each(["", "unknown", "256.1.1.1", "1.2.3", "1:2:3", "1::2::3", "1:2:3:4:5:6:7:8:9", "::fffe:1.2.3.4", "12345::"])(
    "%j is not an address",
    (address) => {
      expect(addressBlock(address)).toBeNull();
    },
  );

  test("reaches Convex only as a keyed hash, the same for one IPv6 /64", async () => {
    const key = await addressKey("2001:db8:85a3:8d3::1", SECRET);
    expect(key && isAddressKey(key)).toBe(true);
    expect(await addressKey("2001:db8:85a3:8d3:ffff::2", SECRET)).toBe(key);
    expect(await addressKey("2001:db8:85a3:8d4::1", SECRET)).not.toBe(key);
    expect(await addressKey("2001:db8:85a3:8d3::1", `${SECRET}x`)).not.toBe(key);
    expect(await addressKey("nonsense", SECRET)).toBeNull();
  });
});

describe("what a browser may send", () => {
  test("is rebuilt field by field, so it cannot add a secret or an address", () => {
    expect(
      readSearchRequest({ ...valid, gateway: "mine", address: "c".repeat(64), extra: 1 }),
    ).toEqual(valid);
    expect(readSearchRequest({ query: "lord", filters: {}, visitor: VISITOR })).toEqual({
      query: "lord",
      filters: {},
      visitor: VISITOR,
    });
  });

  test.each([
    null,
    "lord",
    { filters: {}, visitor: VISITOR },
    { query: 1, filters: {}, visitor: VISITOR },
    { query: "lord", visitor: VISITOR },
    { query: "lord", filters: { testament: "middle" }, visitor: VISITOR },
    { query: "lord", filters: { bookKey: 1 }, visitor: VISITOR },
    { query: "lord", filters: {} },
  ])("refuses %j", (value) => {
    expect(readSearchRequest(value)).toBeNull();
  });
});

describe("/api/search", () => {
  test("calls Convex's search with the secret, and answers what it returns", async () => {
    const answer = { kind: "results", mode: "keyword", results: [] };
    fetchAction.mockResolvedValue(answer);
    const response = await post(valid);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(answer);
    const [, args] = fetchAction.mock.calls[0];
    expect(args).toEqual({ ...valid, gateway: SECRET });
  });

  test("adds the hashed address on Vercel, never the address itself", async () => {
    vi.stubEnv("VERCEL", "1");
    fetchAction.mockResolvedValue({ kind: "results", mode: "keyword", results: [] });
    await post(valid, { "x-vercel-forwarded-for": "203.0.113.7" });
    const [, args] = fetchAction.mock.calls[0];
    expect(args.address).toBe(await addressKey("203.0.113.7", SECRET));
    expect(JSON.stringify(args)).not.toContain("203.0.113.7");
  });

  test("ignores forwarding headers off Vercel, where a caller could set them", async () => {
    fetchAction.mockResolvedValue({ kind: "results", mode: "keyword", results: [] });
    await post(valid, { "x-forwarded-for": "203.0.113.7" });
    expect(fetchAction.mock.calls[0][1]).not.toHaveProperty("address");
  });

  test("passes a refusal on as 429 with the wait", async () => {
    fetchAction.mockRejectedValue(new ConvexError({ code: "rate-limited", retryAfterSeconds: 3 }));
    const response = await post(valid);
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("3");
    expect(await response.json()).toEqual({ code: "rate-limited", retryAfterSeconds: 3 });
  });

  test("says when search is not set up, without calling Convex", async () => {
    vi.stubEnv("SEARCH_GATEWAY_SECRET", "");
    expect((await post(valid)).status).toBe(503);
    vi.stubEnv("SEARCH_GATEWAY_SECRET", "short");
    expect((await post(valid)).status).toBe(503);
    expect(fetchAction).not.toHaveBeenCalled();
  });

  test.each([
    ["not JSON", "{"],
    ["the wrong shape", { query: "lord" }],
    ["too large", { ...valid, query: "x".repeat(20_000) }],
  ])("refuses a request that is %s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(fetchAction).not.toHaveBeenCalled();
  });

  test("gives up after 15 seconds", async () => {
    vi.useFakeTimers();
    fetchAction.mockReturnValue(new Promise(() => {}));
    const pending = post(valid);
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await pending).status).toBe(504);
  });

  test("hides other failures, and logs nothing of the query", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchAction.mockRejectedValue(new Error(`Server Error: ${valid.query} private`));
    const response = await post({ ...valid, query: "my private question" });
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ code: "failed" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private");
  });
});
