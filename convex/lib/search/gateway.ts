/**
 * The public search answers only the web app's server (ADR 0015). The browser
 * asks `/api/search`, which knows the caller's IP address; that server calls
 * Convex with `SEARCH_GATEWAY_SECRET`, set on both. A caller that skips it
 * and calls Convex directly cannot give the secret, so cannot skip the limit
 * by address either.
 */

/** Shorter secrets are refused, as if none were set. */
export const MIN_SECRET_LENGTH = 32;

export class GatewayError extends Error {}

/** Throws unless `given` is this deployment's gateway secret. */
export function checkGateway(given: string, expected = process.env.SEARCH_GATEWAY_SECRET) {
  if (!expected || expected.length < MIN_SECRET_LENGTH) {
    throw new GatewayError("Search is not set up: SEARCH_GATEWAY_SECRET is missing");
  }
  if (!sameText(given, expected)) {
    throw new GatewayError("Search is answered only through the web app");
  }
}

/**
 * Compares in a time that depends on the lengths only, not on where the
 * strings first differ. Convex's default runtime has no `timingSafeEqual`.
 */
function sameText(a: string, b: string) {
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) {
    difference |= (a.charCodeAt(i % Math.max(a.length, 1)) || 0) ^ b.charCodeAt(i);
  }
  return difference === 0;
}

const ADDRESS_KEY = /^[0-9a-f]{64}$/;

/** A keyed hash of an IP address, as `/api/search` sends it: never the address. */
export function isAddressKey(value: string) {
  return ADDRESS_KEY.test(value);
}
