import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Frame } from "../../../_shared/frame";
import { books } from "../../../_shared/translations";
import { Comparison } from "../../comparison";

// The address names the chapter, so wait for the server-rendered page.
export const instant = false;

export function generateStaticParams() {
  return books.map((book) => ({ book: book.slug, chapter: String(book.chapter) }));
}

export const metadata: Metadata = { title: "Comparison design · Cross App" };

export default async function Page({ params }: { params: Promise<{ book: string; chapter: string }> }) {
  const { book, chapter } = await params;
  const match = books.find((b) => b.slug === book && String(b.chapter) === chapter);
  if (!match) notFound();
  return (
    <Frame current="compare">
      {/* The verse range and translations come from the query string. */}
      <Suspense fallback={<p className="p-6">Loading comparison…</p>}>
        <Comparison bookId={match.id} />
      </Suspense>
    </Frame>
  );
}
