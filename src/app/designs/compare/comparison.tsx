"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { ReaderHeader } from "../_shared/reader-header";
import {
  allNumbers,
  books,
  chapterHref,
  chapterIn,
  compareHref,
  missingReason,
  translationIds,
  translations,
  verseText,
  type TranslationId,
} from "../_shared/translations";

const columns = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3"];
const select = "h-11 rounded-lg border border-input bg-card px-2 text-base text-card-foreground lg:h-9 lg:text-sm";

export function Comparison({ bookId }: { bookId: string }) {
  const router = useRouter();
  const query = useSearchParams();
  const numbers = allNumbers(bookId);
  const first = numbers[0];
  const last = numbers.at(-1)!;
  const name = `${chapterIn("bsb", bookId).book} ${chapterIn("bsb", bookId).number}`;

  const requested = query.get("translations")?.split(",") ?? [];
  const known = translationIds.filter((id) => requested.includes(id));
  const chosen: TranslationId[] = known.length ? known : [...translationIds];

  const verses = query.get("verses");
  const match = /^(\d+)(?:-(\d+))?$/.exec(verses ?? "");
  const start = match ? Number(match[1]) : first;
  const end = match ? Number(match[2] ?? match[1]) : last;
  const invalid = verses !== null && (!match || !numbers.includes(start) || !numbers.includes(end) || end < start);
  const from = invalid ? first : start;
  const to = invalid ? last : end;
  const whole = from === first && to === last;
  const rows = numbers.filter((n) => n >= from && n <= to);

  const go = (a: number, b: number, ids: readonly string[] = chosen) =>
    router.replace(compareHref(bookId, a === first && b === last ? undefined : a, b, ids), { scroll: false });

  return (
    <div className="example theme-b flex flex-col">
      <ReaderHeader>
        <a href={chapterHref(chosen[0], bookId, whole ? undefined : from)} className="inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
          Open chapter
        </a>
      </ReaderHeader>

      <section aria-label="Comparison controls" className="border-b border-border bg-card px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-col gap-3">
          <h1 className="text-2xl font-bold">
            Compare {name}
            {!whole && `:${from}${to > from ? `–${to}` : ""}`}
          </h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm">
              Chapter
              <select className={select} value={bookId} onChange={(e) => router.push(compareHref(e.target.value, undefined, undefined, chosen))}>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>{chapterIn("bsb", b.id).book} {b.chapter}</option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              From verse
              <select className={select} value={from} onChange={(e) => go(Number(e.target.value), Math.max(to, Number(e.target.value)))}>
                {numbers.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              To
              <select className={select} value={to} onChange={(e) => go(Math.min(from, Number(e.target.value)), Number(e.target.value))}>
                {numbers.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            {!whole && (
              <button type="button" className="min-h-11 text-sm font-medium text-primary underline underline-offset-4 lg:min-h-9" onClick={() => go(first, last)}>
                Whole chapter
              </button>
            )}
            <fieldset className="flex flex-wrap items-center gap-x-4">
              <legend className="sr-only">Translations to compare (at least one)</legend>
              {translationIds.map((id) => {
                const on = chosen.includes(id);
                return (
                  <label key={id} className="flex min-h-11 items-center gap-2 text-sm lg:min-h-9">
                    <input
                      type="checkbox"
                      className="size-5 accent-(--primary)"
                      checked={on}
                      disabled={on && chosen.length === 1}
                      onChange={() => go(from, to, translationIds.filter((t) => (t === id ? !on : chosen.includes(t))))}
                    />
                    {translations[id].code}
                  </label>
                );
              })}
            </fieldset>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16">
        <p role="status" className="py-3 text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? "verse" : "verses"} in {chosen.map((id) => translations[id].code).join(", ")}
        </p>
        {invalid && (
          <p role="alert" className="mb-4 rounded-lg border border-dashed border-input bg-card p-4 text-sm">
            “{verses}” isn’t a verse range in {name}. It runs from verse {first} to {last}. Showing the whole chapter.
          </p>
        )}

        {/* Column names stay pinned. Each cell also names its translation for narrow screens and screen readers. */}
        <div aria-hidden className={cn("sticky top-0 z-10 hidden gap-px border border-border bg-border lg:grid lg:ml-14", columns[chosen.length])}>
          {chosen.map((id) => (
            <p key={id} className="bg-card px-4 py-2 text-sm font-semibold">
              {translations[id].name} <span className="font-normal text-muted-foreground">{translations[id].code}</span>
            </p>
          ))}
        </div>

        <ol className="flex flex-col">
          {rows.map((number) => (
            <li key={number} id={`verse-${number}`} className="scroll-mt-14 border-b border-border py-3 lg:flex lg:py-0">
              <h2 className="pb-2 text-sm font-semibold lg:w-14 lg:shrink-0 lg:pt-4">
                <span className="lg:sr-only">Verse </span>
                {number}
              </h2>
              <div className={cn("grid flex-1 gap-px overflow-hidden rounded-lg border border-border bg-border lg:rounded-none lg:border-y-0", columns[chosen.length])}>
                {chosen.map((id) => {
                  const text = verseText(id, bookId, number);
                  const reason = text ? null : missingReason(id, bookId, number);
                  return (
                    <div key={id} className="min-w-0 bg-card px-4 py-3">
                      <h3 className="mb-1 text-xs font-semibold text-muted-foreground lg:sr-only">{translations[id].code}</h3>
                      {text ? (
                        <p className="scripture text-lg leading-8 text-pretty break-words">{text}</p>
                      ) : (
                        <div className="flex flex-col gap-1 rounded-md border border-dashed border-input bg-muted p-3 text-sm">
                          <strong>{reason!.title}</strong>
                          <span className="text-muted-foreground">{reason!.note}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>

        <footer className="mt-8 flex flex-col gap-1 text-sm text-muted-foreground">
          {chosen.map((id) => (
            <p key={id}>{translations[id].name} ({translations[id].code}). Listed as public domain by the Free Use Bible API.</p>
          ))}
          <p>[Attribution and rights statements from the license review]</p>
          <p>Differences between translations are not marked: neither text is a correction of another.</p>
        </footer>
      </main>
    </div>
  );
}
