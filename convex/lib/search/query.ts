/**
 * Checks a search query and normalizes it conservatively. Every word is kept,
 * including "not", "no", "never" and "without": dropping them would change what
 * the question means. Only the form changes: Unicode form, curly quotes and
 * apostrophes, control characters and spacing.
 *
 * Search is built for English. Other languages are not detected or refused;
 * they are searched as they are.
 */

export const QUERY_LIMITS = { minLength: 2, maxLength: 200 };

export type QueryCheck =
  | { ok: true; text: string }
  | { ok: false; reason: "too-short" | "too-long" | "no-words"; message: string };

export function normalizeQuery(raw: string) {
  return raw
    .normalize("NFKC")
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Longer input is refused before any normalizing, so a huge argument costs
 * little. Generous: spacing and combining marks may shrink a lot.
 */
export const MAX_RAW_LENGTH = QUERY_LIMITS.maxLength * 10;

export function checkQuery(raw: string): QueryCheck {
  const { minLength, maxLength } = QUERY_LIMITS;
  const tooLong = {
    ok: false,
    reason: "too-long",
    message: `Use ${maxLength} characters or fewer`,
  } as const;
  if (raw.length > MAX_RAW_LENGTH) return tooLong;
  const text = normalizeQuery(raw);
  // Counted in characters a reader sees, not UTF-16 units.
  const length = [...text].length;
  if (length < minLength) {
    return {
      ok: false,
      reason: "too-short",
      message: `Type at least ${minLength} characters`,
    };
  }
  if (length > maxLength) return tooLong;
  if (!/[\p{L}\p{N}]/u.test(text)) {
    return { ok: false, reason: "no-words", message: "Type a word, a question or a reference" };
  }
  return { ok: true, text };
}
