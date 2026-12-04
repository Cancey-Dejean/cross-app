import { fetchQuery } from "convex/nextjs";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";

import { CompareControls } from "@/components/compare/compare-controls";
import { chosenOf, rangeLabel, rangeOf, type CompareData, type Range } from "@/components/compare/compare-state";
import { CompareTable } from "@/components/compare/compare-table";
import { Attribution } from "@/components/reader/attribution";

import { api } from "../../../../../convex/_generated/api";
import { chapterHref } from "../../../../../convex/lib/links";

// Rendered on each request, like the reader (see its page for the status code).
export const instant = false;

type Props = PageProps<"/compare/[book]/[chapter]">;

const loadChapter = cache((book: string, chapter: number) =>
  fetchQuery(api.compare.chapter, { book, chapter }),
);

async function chapterFor(params: Props["params"]) {
  const { book, chapter } = await params;
  if (!/^[1-9]\d{0,2}$/.test(chapter)) notFound();
  // Convex's server client needs a real request (see the reader's page).
  await connection();
  return (await loadChapter(book, Number(chapter))) ?? notFound();
}

const first = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await chapterFor(params);
  return { title: `Compare ${data.book.title} ${data.chapter} · Cross App` };
}

/** The first translation shown, at the first verse when part of the chapter is shown. */
function openChapterHref(data: CompareData, range: Range, chosen: string[]) {
  const index = data.translations.findIndex((t) => t.slug === chosen[0]);
  if (range.whole) return chapterHref(chosen[0], data.book.slug, data.chapter);
  const cell = data.rows.find((r) => r.number === range.from)?.cells[index];
  return cell?.kind === "text"
    ? chapterHref(chosen[0], cell.own.book, cell.own.chapter, cell.own.verse)
    : chapterHref(chosen[0], data.book.slug, data.chapter, range.from);
}

export default async function ComparePage({ params, searchParams }: Props) {
  const data = await chapterFor(params);
  const query = await searchParams;
  const numbers = data.rows.map((r) => r.number);
  const verses = first(query.verses);
  const range = rangeOf(verses, numbers);
  const available = data.translations.map((t) => t.slug);
  const chosen = chosenOf(first(query.translations), available);
  const books = await fetchQuery(api.reader.navigation, { translation: available[0] });
  const shown = data.translations.filter((t) => chosen.includes(t.slug));
  const count = numbers.filter((n) => n >= range.from && n <= range.to).length;
  const name = `${data.book.title} ${data.chapter}`;

  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border bg-card px-4 py-1">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold">
          Cross App
        </Link>
        <a
          href={openChapterHref(data, range, chosen)}
          className="inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline"
        >
          Open chapter
        </a>
      </header>

      <section aria-label="Comparison controls" className="border-b border-border bg-card px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          <h1 className="text-2xl font-bold">Compare {rangeLabel(data, range)}</h1>
          <CompareControls
            books={books ?? []}
            numbers={numbers}
            translations={data.translations}
            book={data.book.slug}
            chapter={data.chapter}
            from={range.from}
            to={range.to}
            chosen={chosen}
          />
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
        <p role="status" className="py-3 text-sm text-muted-foreground">
          {count} {count === 1 ? "verse" : "verses"} in {shown.map((t) => t.shortName).join(", ")}
        </p>
        {range.invalid && (
          <p role="alert" className="mb-4 rounded-lg border border-dashed border-input bg-card p-4 text-sm">
            “{verses}” isn’t a verse range in {name}. It runs from verse {numbers[0]} to{" "}
            {numbers.at(-1)}. Showing the whole chapter.
          </p>
        )}
        <CompareTable data={data} range={range} chosen={chosen} />
        <Attribution
          sources={shown.map((t) => ({ credit: t.attribution, retrievedAt: t.retrievedAt }))}
        >
          <p>Differences between translations are not marked: neither text is a correction of another.</p>
        </Attribution>
      </main>
    </div>
  );
}
