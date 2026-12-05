/**
 * Server only: what `/api/search` needs to call Convex's search for a browser
 * (ADR 0015). The caller's IP address is read only on Vercel, which sets the
 * forwarding headers itself, so a caller cannot choose them; elsewhere, as in
 * development, there is no address limit. The address never leaves this
 * server: Convex gets a keyed hash of it, of a whole IPv6 /64, since one
 * home or phone usually holds all of one.
 */
import type { SearchFilters } from "../../convex/lib/search/filters";

/** Vercel's own copy is kept even when another proxy rewrites the others. */
const ADDRESS_HEADERS = ["x-vercel-forwarded-for", "x-real-ip", "x-forwarded-for"];

export function clientAddress(
  headers: Headers,
  onVercel = process.env.VERCEL === "1",
): string | null {
  if (!onVercel) return null;
  for (const name of ADDRESS_HEADERS) {
    const first = headers.get(name)?.split(",")[0]?.trim();
    if (first) return first;
  }
  return null;
}

/** An IPv4 address, or the /64 an IPv6 address is in; `null` if neither. */
export function addressBlock(address: string): string | null {
  const plain = address.trim().toLowerCase().replace(/%.*$/, "");
  if (plain.includes(".")) {
    // IPv4, or IPv4 written as IPv6 (`::ffff:192.0.2.1`).
    const colon = plain.lastIndexOf(":");
    if (colon === -1) return ipv4(plain);
    const prefix = plain.slice(0, colon + 1);
    return /^(?:::|(?:0{1,4}:){5})ffff:$/.test(prefix) ? ipv4(plain.slice(colon + 1)) : null;
  }
  const halves = plain.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const groups = [...head, ...Array<string>(missing).fill("0"), ...tail];
  if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
  return `${groups
    .slice(0, 4)
    .map((group) => group.padStart(4, "0"))
    .join(":")}::/64`;
}

function ipv4(text: string): string | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  if (!parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return null;
  return parts.map(Number).join(".");
}

/**
 * The key Convex limits by: an HMAC of the address block with the gateway
 * secret, so the stored key cannot be turned back into an address by trying
 * them all. `null` when the address cannot be read.
 */
export async function addressKey(address: string, secret: string): Promise<string | null> {
  const block = addressBlock(address);
  if (!block) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`search address limit\n${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(block));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type SearchRequest = { query: string; filters: SearchFilters; visitor: string };

/**
 * What a browser may send, rebuilt field by field so that it cannot add the
 * gateway secret or an address of its own. Convex checks the values.
 */
export function readSearchRequest(value: unknown): SearchRequest | null {
  if (typeof value !== "object" || value === null) return null;
  const { query, filters, visitor } = value as Record<string, unknown>;
  if (typeof query !== "string" || typeof visitor !== "string") return null;
  if (typeof filters !== "object" || filters === null) return null;
  const { testament, bookKey } = filters as Record<string, unknown>;
  if (testament !== undefined && testament !== "old" && testament !== "new") return null;
  if (bookKey !== undefined && typeof bookKey !== "string") return null;
  return {
    query,
    visitor,
    filters: {
      ...(testament !== undefined && { testament }),
      ...(bookKey !== undefined && { bookKey }),
    },
  };
}
