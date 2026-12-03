import { fetchQuery } from "convex/nextjs";
import { connection } from "next/server";

import { api } from "../../../convex/_generated/api";

/** The landing page's sample: a real passage, read from the database. */
const FEATURED = "Deuteronomy 14:8";

export async function FeaturedPassage() {
  // Convex's server client calls `Math.random()` when it is created, which
  // Next.js rejects while prerendering. Wait for a real request first.
  await connection();
  const response = await fetchQuery(api.search.reference, { query: FEATURED });
  const hit = response?.kind === "results" ? response.results[0] : null;
  if (!hit) return null;
  return (
    <figure className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
      <blockquote className="font-scripture text-xl leading-9 sm:text-2xl sm:leading-10">
        <mark className="box-decoration-clone bg-mark text-inherit">{hit.text}</mark>
      </blockquote>
      <figcaption className="text-sm text-muted-foreground">
        {hit.label} · {hit.translation.name}
      </figcaption>
    </figure>
  );
}
