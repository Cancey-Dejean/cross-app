"use client";

import type { ComponentProps } from "react";

/**
 * Changes the search page's address without loading a page, so the results stay
 * while a passage opens or more results show. Back and Forward still work.
 */
export function goTo(href: string, how: "push" | "replace" = "push") {
  if (how === "push") window.history.pushState(null, "", href);
  else window.history.replaceState(null, "", href);
}

/** A link within the search page. Opening it in a new tab still works. */
export function StateLink({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  return (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
        if (event.defaultPrevented || modified || event.button !== 0) return;
        event.preventDefault();
        goTo(href);
      }}
      {...props}
    />
  );
}
