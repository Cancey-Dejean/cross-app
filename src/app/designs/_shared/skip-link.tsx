"use client";

export function SkipLink() {
  return (
    <button
      type="button"
      className="sr-only rounded bg-white px-2 py-1 text-neutral-950 focus:not-sr-only"
      onClick={() => {
        const main = document.querySelector("main");
        main?.setAttribute("tabindex", "-1");
        main?.focus();
      }}
    >
      Skip to content
    </button>
  );
}
