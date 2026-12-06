import type { ReactNode } from "react";

import type { CrossReferenceCredit as Credit } from "../../../convex/lib/related";

const date = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

const linkClass = "underline underline-offset-4";

/** The approved wording, exactly, with the dataset's name and license linked. */
function linked(credit: Credit): ReactNode[] {
  const links = [
    { text: credit.name, href: credit.website },
    { text: credit.license, href: credit.licenseUrl },
  ];
  const parts: ReactNode[] = [];
  let rest = credit.text;
  for (const link of links) {
    const at = rest.indexOf(link.text);
    if (at === -1) continue;
    parts.push(
      rest.slice(0, at),
      <a key={link.href} href={link.href} className={linkClass}>
        {link.text}
      </a>,
    );
    rest = rest.slice(at + link.text.length);
  }
  return [...parts, rest];
}

/**
 * The cross-reference credit approved on 2026-12-04, followed by when the
 * shown links' chapters were retrieved (ADR 0005).
 */
export function CrossReferenceCredit({ credit }: { credit: Credit }) {
  const from = date.format(credit.retrievedFrom);
  const to = date.format(credit.retrievedTo);
  return (
    <p className="text-xs text-muted-foreground">
      {linked(credit)} Retrieved through the Free Use Bible API{" "}
      {from === to ? `on ${from}` : `between ${from} and ${to}`}.
    </p>
  );
}
