const date = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** The credit wording approved on 2026-11-29. */
export function Attribution({
  credit,
  retrievedAt,
}: {
  credit: string;
  retrievedAt: number;
}) {
  return (
    <footer className="mt-10 border-t border-border pt-4 text-sm text-muted-foreground">
      <p>
        {credit} Retrieved through the Free Use Bible API on{" "}
        {date.format(retrievedAt)}.
      </p>
    </footer>
  );
}
