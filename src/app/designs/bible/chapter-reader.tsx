"use client";

import { Link2, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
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
  type TranslationId,
} from "../_shared/translations";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/** The verse named by `#verse-7`, or null. */
function useTargetVerse() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const match = /^#verse-(\d+)$/.exec(hash);
  return match ? Number(match[1]) : null;
}

/** Clears the pinned header when the browser jumps to a verse. */
const anchor = "scroll-mt-52 sm:scroll-mt-36";

export function ChapterReader({ translation, bookId }: { translation: TranslationId; bookId: string }) {
  const target = useTargetVerse();
  // Set when a verse is chosen by keyboard, so focus can move to its actions.
  const [keyboardPick, setKeyboardPick] = useState<number | null>(null);
  const chapter = chapterIn(translation, bookId);
  const numbers = allNumbers(bookId);
  const unknown = target !== null && !numbers.includes(target);
  const selected = target !== null && !unknown ? target : null;
  const selectedMissing = selected !== null && !chapter.verses.some((v) => v.number === selected);

  return (
    <div className="example theme-b flex flex-col bg-card!">
      <ReaderHeader />
      <section aria-label="Chapter controls" className="sticky top-0 z-20 border-b border-border bg-card px-4 py-2">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
          <label className="flex items-center">
            <span className="sr-only">Chapter</span>
            <select
              value={bookId}
              onChange={(event) => window.location.assign(chapterHref(translation, event.target.value))}
              className="h-11 rounded-lg border border-input bg-card px-2 text-base font-semibold text-card-foreground lg:h-9"
            >
              {books.map((book) => (
                <option key={book.id} value={book.id}>
                  {chapterIn(translation, book.id).book} {book.chapter}
                </option>
              ))}
            </select>
          </label>
          <nav aria-label="Translation" className="flex rounded-lg border border-input p-0.5">
            {translationIds.map((id) => (
              // A plain link: the same verse stays targeted in the new translation.
              <a
                key={id}
                href={chapterHref(id, bookId, selected ?? undefined)}
                aria-current={id === translation ? "page" : undefined}
                aria-label={`${translations[id].code}, ${translations[id].name}`}
                className={cn(
                  "inline-flex min-h-10 min-w-12 items-center justify-center rounded-md px-2 text-sm font-medium hover:bg-muted lg:min-h-8",
                  id === translation && "bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {translations[id].code}
              </a>
            ))}
          </nav>
          <a
            href={compareHref(bookId, selected ?? undefined)}
            className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline lg:min-h-9"
          >
            Compare {selected ? `verse ${selected}` : "translations"}
          </a>
        </div>
      </section>

      <main className="mx-auto w-full max-w-2xl px-5 py-8 pb-36">
        <h1 className="text-3xl font-bold">
          {chapter.book} {chapter.number}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{translations[translation].name}</p>

        {unknown && (
          <p role="alert" className="mt-5 rounded-lg border border-dashed border-input p-4 text-sm">
            {chapter.book} {chapter.number} has no verse {target}. The chapter is shown from the start.
          </p>
        )}

        <div className="scripture mt-6 text-lg leading-9">
          {numbers.map((number, index) => {
            const verse = chapter.verses.find((v) => v.number === number);
            const heading = chapter.sections.find((s) => s.verses[0]?.number === number)?.heading;
            if (!verse) {
              // One note covers a run of missing numbers, and every number in it links to the note.
              const has = (n: number) => chapter.verses.some((v) => v.number === n);
              if (index > 0 && !has(numbers[index - 1])) return null;
              const after = numbers.slice(index).findIndex(has);
              const run = numbers.slice(index, after === -1 ? undefined : index + after);
              const wanted = selected !== null && run.includes(selected) ? selected : number;
              const reason = missingReason(translation, bookId, wanted);
              const other = translationIds.find((id) => chapterIn(id, bookId).verses.some((v) => v.number === wanted))!;
              return (
                <aside
                  key={number}
                  id={`verse-${number}`}
                  className={cn(
                    anchor,
                    "relative my-4 flex flex-col items-start gap-1 rounded-lg border border-dashed border-input bg-muted p-4 font-(family-name:--font-ui) text-sm leading-6",
                    run.includes(selected ?? -1) && "border-2 border-solid border-primary",
                  )}
                >
                  {run.slice(1).map((n) => (
                    <span key={n} id={`verse-${n}`} className={cn("absolute top-0", anchor)} />
                  ))}
                  <strong>
                    {run.length > 1
                      ? `The ${translations[translation].code} has no ${chapter.book} ${chapter.number}:${run[0]}–${run.at(-1)}`
                      : reason.title}
                  </strong>
                  <span className="text-muted-foreground">{reason.note}</span>
                  <a href={chapterHref(other, bookId, wanted)} className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 lg:min-h-8">
                    Read verse {wanted} in the {translations[other].code}
                  </a>
                </aside>
              );
            }
            return (
              <Fragment key={number}>
                {heading && (
                  <h2 className="mt-6 mb-2 block font-(family-name:--font-ui) text-sm font-semibold text-muted-foreground">
                    {heading}
                  </h2>
                )}
                <span id={`verse-${number}`} className={anchor}>
                  <a
                    href={`#verse-${number}`}
                    onClick={(event) => setKeyboardPick(event.detail === 0 ? number : null)}
                    aria-label={`Verse ${number}, link`}
                    aria-current={selected === number ? "true" : undefined}
                    className="mr-0.5 inline-block min-w-6 rounded text-center align-super font-(family-name:--font-ui) text-xs leading-6 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {number}
                  </a>
                  {selected === number ? (
                    <mark className="box-decoration-clone bg-(--mark) text-inherit">{verse.text}</mark>
                  ) : (
                    verse.text
                  )}{" "}
                </span>
              </Fragment>
            );
          })}
        </div>

        <footer className="mt-10 flex flex-col gap-1 border-t border-border pt-4 text-sm text-muted-foreground">
          <p>
            {translations[translation].name} ({translations[translation].code}). Listed as public domain by the
            Free Use Bible API.
          </p>
          <p>[Attribution and rights statement from the license review]</p>
        </footer>
      </main>

      {selected !== null && (
        <VerseBar
          key={`${translation}-${selected}`}
          label={`${chapter.book} ${chapter.number}:${selected}`}
          compare={compareHref(bookId, selected)}
          missing={selectedMissing}
          takeFocus={keyboardPick === selected}
          onClear={() => {
            // Return to the verse that was selected.
            document.querySelector<HTMLElement>(`#verse-${selected} a`)?.focus({ preventScroll: true });
            setKeyboardPick(null);
          }}
        />
      )}
    </div>
  );
}

/** Actions for the targeted verse, within thumb reach on phones. */
function VerseBar({
  label,
  compare,
  missing,
  takeFocus,
  onClear,
}: {
  label: string;
  compare: string;
  missing: boolean;
  takeFocus: boolean;
  onClear: () => void;
}) {
  const [status, setStatus] = useState("");
  const copy = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus) copy.current?.focus({ preventScroll: true });
  }, [takeFocus]);
  return (
    <section
      aria-label="Selected verse"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-input bg-card px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-lg"
    >
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
        <p className="w-full text-sm font-semibold sm:mr-auto sm:w-auto">
          {label}
          {missing && <span className="font-normal text-muted-foreground"> · not in this translation</span>}
        </p>
        <Button
          ref={copy}
          className="h-11 lg:h-9"
          onClick={() =>
            navigator.clipboard.writeText(window.location.href).then(
              () => setStatus("Link copied"),
              () => setStatus("Couldn’t copy. Copy the address from your browser."),
            )
          }
        >
          <Link2 data-icon="inline-start" aria-hidden />
          Copy link
        </Button>
        <Button variant="outline" className="h-11 border-input lg:h-9" nativeButton={false} render={<a href={compare} />}>
          Compare
        </Button>
        <Button
          variant="ghost"
          aria-label="Clear selected verse"
          className="size-11 lg:size-9"
          onClick={() => {
            history.pushState(null, "", window.location.pathname);
            window.dispatchEvent(new HashChangeEvent("hashchange"));
            onClear();
          }}
        >
          <X aria-hidden />
        </Button>
        <p role="status" className="w-full text-sm text-muted-foreground empty:hidden">{status}</p>
      </div>
    </section>
  );
}
