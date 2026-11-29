import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Frame } from "../../../../_shared/frame";
import { books, translationIds, translations, type TranslationId } from "../../../../_shared/translations";
import { ChapterReader } from "../../../chapter-reader";

// The address names the chapter, so wait for the server-rendered page.
export const instant = false;

export function generateStaticParams() {
  return translationIds.flatMap((translation) =>
    books.map((book) => ({ translation, book: book.slug, chapter: String(book.chapter) })),
  );
}

export const metadata: Metadata = { title: "Chapter reader design · Cross App" };

export default async function Page({
  params,
}: {
  params: Promise<{ translation: string; book: string; chapter: string }>;
}) {
  const { translation, book, chapter } = await params;
  const match = books.find((b) => b.slug === book && String(b.chapter) === chapter);
  if (!match || !Object.hasOwn(translations, translation)) notFound();
  return (
    <Frame current="reader">
      <ChapterReader translation={translation as TranslationId} bookId={match.id} />
    </Frame>
  );
}
