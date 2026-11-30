"use client";

import { useEffect, useSyncExternalStore } from "react";

// Only `hashchange`: `popstate` fires before the browser has finished jumping to
// the verse, and the jump would take focus back from the verse's actions.
function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The verse named by `#verse-7`, or null. */
export function useTargetVerse() {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => "",
  );
  const match = /^#verse-(\d+)$/.exec(hash);
  return match ? Number(match[1]) : null;
}

/** Removes the targeted verse without leaving the page. */
export function clearTargetVerse() {
  history.pushState(null, "", window.location.pathname);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * The page arrives in pieces, so a browser can miss the jump to `#verse-7`.
 * Finish it, but only while the page is still at the top: a position the
 * browser or the reader chose is left alone.
 */
export function useInitialVerseScroll() {
  useEffect(() => {
    if (window.scrollY > 0 || !/^#verse-\d+$/.test(window.location.hash)) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
}
