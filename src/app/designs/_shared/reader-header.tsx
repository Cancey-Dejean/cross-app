import Link from "next/link";

/** Top bar shared by the reader and comparison screens. */
export function ReaderHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 border-b border-border bg-card px-4 py-1">
      <Link href="/designs/search" className="inline-flex min-h-11 items-center font-bold">
        Cross App
      </Link>
      <div className="flex flex-wrap items-center gap-x-4">
        {children}
        <Link href="/designs/search" className="inline-flex min-h-11 items-center text-sm font-medium underline-offset-4 hover:underline">
          Search
        </Link>
      </div>
    </header>
  );
}
