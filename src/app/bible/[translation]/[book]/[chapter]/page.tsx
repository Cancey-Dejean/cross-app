import { fetchQuery } from "convex/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { Attribution } from "@/components/reader/attribution";
import { ChapterControls } from "@/components/reader/chapter-controls";
import { ChapterText } from "@/components/reader/chapter-text";

import { api } from "../../../../../../convex/_generated/api";

// The chapter comes from the database on each request. With Cache Components the
// response status is sent before this page runs (see the Next.js `loading`
// guide, "Status codes"). So `src/proxy.ts` answers an address that cannot exist
// with a 404 first; a chapter of the canon that is not stored reaches this page,
// which shows the not-found page, marked `noindex`, with status 200.
export const instant = false;

type Props = PageProps<"/bible/[translation]/[book]/[chapter]">;

const loadChapter = cache(
  (translation: string, book: string, chapter: number) =>
    fetchQuery(api.reader.chapter, { translation, book, chapter }),
);

async function chapterFor(params: Props["params"]) {
  const { translation, book, chapter } = await params;
  if (!/^[1-9]\d{0,2}$/.test(chapter)) notFound();
  // Convex's server client calls `Math.random()` when it is created, which
  // Next.js rejects while prerendering. Wait for a real request first.
  await connection();
  const data = await loadChapter(translation, book, Number(chapter));
  return data ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await chapterFor(params);
  return {
    title: `${data.book.name} ${data.chapter} (${data.translation.shortName}) · Cross App`,
  };
}

export default async function ChapterPage({ params }: Props) {
  const data = await chapterFor(params);
  const books = await fetchQuery(api.reader.navigation, {
    translation: data.translation.slug,
  });

  return (
    <div className="flex flex-1 flex-col bg-card">
      <header className="border-b border-border px-4 py-1">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
      </header>
      <ChapterControls
        books={books ?? []}
        translations={data.translations}
        translation={data.translation.slug}
        book={data.book.slug}
        chapter={data.chapter}
        counterparts={data.counterparts}
      />
      <main className="mx-auto w-full max-w-2xl px-5 py-8 pb-36">
        <h1 className="text-3xl font-bold">
          {data.book.name} {data.chapter}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.translation.name}
        </p>
        <ChapterText data={data} />
        <Attribution
          sources={[
            { credit: data.translation.attribution, retrievedAt: data.retrievedAt },
          ]}
        />
      </main>
    </div>
  );
}
