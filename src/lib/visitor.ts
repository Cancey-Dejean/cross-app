/**
 * A random id for this tab, sent with each search so the service can keep one
 * tab's searches within a fair share (`convex/lib/search/limits.ts`). It is
 * kept in session storage, so it ends with the tab, and says nothing about the
 * visitor. Browser only.
 */
const STORAGE_KEY = "search-visitor";

/** Used when session storage is unavailable, as in some private windows. */
let fallback: string | undefined;

export function visitorId() {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
    const id = crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    fallback ??= crypto.randomUUID();
    return fallback;
  }
}
