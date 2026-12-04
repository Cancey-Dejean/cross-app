import type { ReactNode } from "react";

const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** The credit wording approved on 2026-11-29, one line per translation shown. */
export function Attribution({
  sources,
  children,
}: {
  sources: { credit: string; retrievedAt: number }[];
  /** A further note, after the credits. */
  children?: ReactNode;
}) {
  return (
    <footer className="mt-10 flex flex-col gap-1 border-t border-border pt-4 text-sm text-muted-foreground">
      {sources.map((source) => (
        <p key={source.credit}>
          {source.credit} Retrieved through the Free Use Bible API on{" "}
          {date.format(source.retrievedAt)}.
        </p>
      ))}
      {children}
    </footer>
  );
}
