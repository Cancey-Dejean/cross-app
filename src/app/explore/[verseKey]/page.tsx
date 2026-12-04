import { fetchQuery } from "convex/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { Explorer } from "@/components/explore/explorer";

import { api } from "../../../../convex/_generated/api";

// Rendered on each request, like the reader (see its page for the status code).
export const instant = false;

type Props = PageProps<"/explore/[verseKey]">;

const loadOrigin = cache((verseKey: string) => fetchQuery(api.explore.origin, { verseKey }));

async function originFor(params: Props["params"]) {
  const { verseKey } = await params;
  if (!/^[1-3A-Z]{3}\.[1-9]\d{0,2}\.[1-9]\d{0,2}$/.test(verseKey)) notFound();
  // Convex's server client needs a real request (see the reader's page).
  await connection();
  return (await loadOrigin(verseKey)) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const origin = await originFor(params);
  return { title: `Cross-references from ${origin.label} · Cross App` };
}

export default async function ExplorePage({ params }: Props) {
  const origin = await originFor(params);
  return (
    <div className="flex flex-1 flex-col">
      {/* The heading is in the banner, so it is inside a landmark while the graph loads. */}
      <header className="border-b border-border bg-card px-4 pt-1 pb-3">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
        <h1 className="mt-2 text-xl font-bold">Cross-references from {origin.label}</h1>
      </header>
      <Suspense
        fallback={
          <p role="status" className="p-4 text-sm text-muted-foreground">
            Loading cross-references…
          </p>
        }
      >
        {/* A new verse starts a new graph. */}
        <Explorer key={origin.key} verseKey={origin.key} label={origin.label} />
      </Suspense>
    </div>
  );
}
