"use client";

import { useSyncExternalStore } from "react";

/** Wide enough for the reading pane beside the results (Tailwind's `lg`). */
const WIDE = "(min-width: 64rem)";

export function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}
